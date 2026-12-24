import { DatabaseProvider } from '@/database/database.provider.js';
import { DocumentChunk } from '@/database/schema/document-chunk.model.js';
import {
  DocumentProcessingStage,
  DocumentProgress,
} from '@/database/schema/document-progress.model.js';
import {
  EmbedDocumentInput,
  EmbedDocumentResult,
  MarkdownChunk,
  ProcessedDocumentPayload,
} from '@/jobs/jobs.interface.js';
import { OllamaEmbeddings } from '@langchain/ollama';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import { eq, inArray, sql } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import { WebsocketGateway } from '@/websocket/websocket.gateway.js';

const DEFAULT_MAX_CHUNK_CHARS = 1500;
const DEFAULT_CHUNK_OVERLAP_CHARS = 200;
const DEFAULT_EMBED_BATCH_SIZE = 16;
const DEFAULT_EMBEDDING_DIMENSIONS = 768;

@Injectable()
export class DocumentEmbeddingService {
  private readonly embeddings: OllamaEmbeddings;
  private readonly maxChunkChars: number;
  private readonly chunkOverlapChars: number;
  private readonly embedBatchSize: number;
  private readonly embeddingDimensions: number;

  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    private readonly websocketGateway: WebsocketGateway,

    config: ConfigService,
  ) {
    this.embeddings = new OllamaEmbeddings({
      baseUrl: config.getOrThrow<string>('app.ai.uri'),
      model: config.getOrThrow<string>('app.ai.models.embedding'),
    });

    this.maxChunkChars =
      config.get<number>('app.ai.embedding.maxChunkChars') ??
      DEFAULT_MAX_CHUNK_CHARS;
    this.chunkOverlapChars =
      config.get<number>('app.ai.embedding.chunkOverlapChars') ??
      DEFAULT_CHUNK_OVERLAP_CHARS;
    this.embedBatchSize =
      config.get<number>('app.ai.embedding.batchSize') ??
      DEFAULT_EMBED_BATCH_SIZE;
    this.embeddingDimensions =
      config.get<number>('app.ai.embedding.dimensions') ??
      DEFAULT_EMBEDDING_DIMENSIONS;
  }

  /**
   * Extracts and normalizes Markdown, chunks it while preserving structure,
   * generates embeddings, persists chunks/vectors, and updates DocumentProgress.
   */
  async embedDocument(
    input: EmbedDocumentInput,
  ): Promise<EmbedDocumentResult> {
    const { fileId, userId, payload } = input;

    const rawMarkdown = this.extractMarkdown(payload);
    const normalized = this.normalizeMarkdown(rawMarkdown);

    const chunks = this.chunkMarkdown(normalized);
    if (chunks.length === 0) {
      throw new UnrecoverableError(
        `No valid chunks produced for document ${fileId}`,
      );
    }

    const saved = await this.loadSavedChunks(fileId, chunks);
    const completedIndexes = new Set(saved.completedIndexes);
    await this.upsertProgress(
      fileId,
      DocumentProcessingStage.EMBEDDING,
      chunks.length,
      completedIndexes.size,
    );
    this.websocketGateway.emitDocumentUpdate(userId, {
      fileId,
      status: 'processing',
      processingStage: 'embedding',
      totalChunks: chunks.length,
      processedChunks: completedIndexes.size,
    });

    const pendingChunks = chunks.filter((chunk) => !completedIndexes.has(chunk.chunkIndex));
    for (let offset = 0; offset < pendingChunks.length; offset += this.embedBatchSize) {
      const batch = pendingChunks.slice(offset, offset + this.embedBatchSize);
      const vectors = await this.embeddings.embedDocuments(batch.map((chunk) => chunk.content));
      this.validateVectors(fileId, batch, vectors);
      await this.persistChunkBatch(
        fileId,
        userId,
        batch,
        vectors,
        chunks.length,
        completedIndexes.size + batch.length,
      );
      for (const chunk of batch) completedIndexes.add(chunk.chunkIndex);
      this.websocketGateway.emitDocumentUpdate(userId, {
        fileId,
        status: 'processing',
        processingStage: 'embedding',
        totalChunks: chunks.length,
        processedChunks: completedIndexes.size,
      });
    }

    await this.upsertProgress(
      fileId,
      DocumentProcessingStage.COMPLETED,
      chunks.length,
      chunks.length,
    );
    this.websocketGateway.emitDocumentUpdate(userId, { fileId, status: 'processing', processingStage: 'completed', totalChunks: chunks.length, processedChunks: chunks.length });

    this.logger.log(
      'info',
      `Persisted ${chunks.length} chunks and embeddings for document ${fileId}`,
    );

    return {
      fileId,
      userId,
      totalChunks: chunks.length,
    };
  }

  private extractMarkdown(payload: ProcessedDocumentPayload): string {
    if (
      !payload ||
      typeof payload.markdown !== 'string' ||
      payload.markdown.trim().length === 0
    ) {
      throw new UnrecoverableError(
        'ProcessedDocumentPayload is missing valid markdown content',
      );
    }

    return payload.markdown;
  }

  private normalizeMarkdown(markdown: string): string {
    return markdown
      .replace(/\r\n?/g, '\n')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /**
   * Splits Markdown into structure-aware chunks by heading sections and atomic
   * blocks (fenced code blocks, tables, and paragraphs) with controlled overlap.
   */
  private chunkMarkdown(markdown: string): MarkdownChunk[] {
    const sections = this.splitIntoHeadingSections(markdown);
    const chunks: MarkdownChunk[] = [];

    for (const section of sections) {
      const blocks = this.splitSectionIntoBlocks(section.body);
      const sectionChunks = this.packBlocksIntoChunks(
        blocks,
        section.headingPath,
      );

      for (const content of sectionChunks) {
        chunks.push({
          chunkIndex: chunks.length,
          content,
          headingPath: section.headingPath,
          tokenCount: this.estimateTokenCount(content),
        });
      }
    }

    return chunks;
  }

  private splitIntoHeadingSections(
    markdown: string,
  ): Array<{ headingPath: string | null; body: string }> {
    const lines = markdown.split('\n');
    const headingStack: Array<{ level: number; text: string }> = [];
    const sections: Array<{ headingPath: string | null; body: string }> = [];

    let currentLines: string[] = [];
    let currentHeadingPath: string | null = null;
    let inFence = false;
    let fenceMarker = '';

    for (const line of lines) {
      const fenceMatch = line.match(/^\s*(```+|~~~+)/);
      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (!inFence) {
          inFence = true;
          fenceMarker = marker;
        } else if (marker === fenceMarker) {
          inFence = false;
          fenceMarker = '';
        }
        currentLines.push(line);
        continue;
      }

      if (!inFence) {
        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
          const body = currentLines.join('\n').trim();
          if (body.length > 0) {
            sections.push({ headingPath: currentHeadingPath, body });
          }

          const level = headingMatch[1].length;
          const text = headingMatch[2].trim();

          while (
            headingStack.length > 0 &&
            headingStack[headingStack.length - 1].level >= level
          ) {
            headingStack.pop();
          }
          headingStack.push({ level, text });

          currentHeadingPath = headingStack.map((h) => h.text).join(' > ');
          currentLines = [line];
          continue;
        }
      }

      currentLines.push(line);
    }

    const trailingBody = currentLines.join('\n').trim();
    if (trailingBody.length > 0) {
      sections.push({ headingPath: currentHeadingPath, body: trailingBody });
    }

    return sections;
  }

  private splitSectionIntoBlocks(sectionBody: string): string[] {
    const lines = sectionBody.split('\n');
    const blocks: string[] = [];
    let buffer: string[] = [];
    let inFence = false;
    let fenceMarker = '';

    const flush = () => {
      const text = buffer.join('\n').trim();
      if (text.length > 0) {
        blocks.push(text);
      }
      buffer = [];
    };

    for (const line of lines) {
      const fenceMatch = line.match(/^\s*(```+|~~~+)/);
      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (!inFence) {
          inFence = true;
          fenceMarker = marker;
        } else if (marker === fenceMarker) {
          inFence = false;
          fenceMarker = '';
        }
        buffer.push(line);
        continue;
      }

      if (!inFence && line.trim() === '') {
        flush();
      } else {
        buffer.push(line);
      }
    }

    flush();
    return blocks;
  }

  private packBlocksIntoChunks(
    blocks: string[],
    headingPath: string | null,
  ): string[] {
    const results: string[] = [];
    const headerPrefix = headingPath ? `[${headingPath}]\n\n` : '';
    let current = '';

    for (const block of blocks) {
      const availableChars = Math.max(1, this.maxChunkChars - headerPrefix.length);

      if (block.length > availableChars) {
        if (current.trim().length > 0) {
          results.push(current.trim());
          current = '';
        }
        const slices = this.isFencedCodeBlock(block)
          ? this.splitOversizedCodeBlock(block, availableChars)
          : this.splitOversizedBlock(block, availableChars);
        for (const slice of slices) {
          results.push(`${headerPrefix}${slice}`.trim());
        }
        continue;
      }

      const candidate = current
        ? `${current}\n\n${block}`
        : `${headerPrefix}${block}`;
      if (candidate.length <= this.maxChunkChars) {
        current = candidate;
      } else {
        results.push(current.trim());
        const overlap = this.extractOverlap(current);
        const withOverlap = overlap
          ? `${headerPrefix}${overlap}\n\n${block}`
          : `${headerPrefix}${block}`;
        current =
          withOverlap.length <= this.maxChunkChars
            ? withOverlap
            : `${headerPrefix}${block}`;
      }
    }

    if (current.trim().length > 0) {
      results.push(current.trim());
    }

    return results;
  }

  private isFencedCodeBlock(block: string): boolean {
    const lines = block.split('\n');
    if (lines.length < 2) {
      return false;
    }
    const openMatch = lines[0].match(/^\s*(```+|~~~+)/);
    const closeMatch = lines[lines.length - 1].match(/^\s*(```+|~~~+)\s*$/);
    return Boolean(
      openMatch && closeMatch && openMatch[1][0] === closeMatch[1][0],
    );
  }

  private splitOversizedCodeBlock(block: string, maxChars: number): string[] {
    const lines = block.split('\n');
    const openFence = lines[0];
    const closeFence = lines[lines.length - 1];
    const bodyLines = lines.slice(1, -1);
    const fenceOverhead = openFence.length + closeFence.length + 2;
    const maxBodyChars = Math.max(1, maxChars - fenceOverhead);

    const chunks: string[] = [];
    let currentBody = '';

    for (const line of bodyLines) {
      if (line.length > maxBodyChars) {
        if (currentBody.length > 0) {
          chunks.push(`${openFence}\n${currentBody}\n${closeFence}`);
          currentBody = '';
        }
        for (let i = 0; i < line.length; i += maxBodyChars) {
          const part = line.slice(i, i + maxBodyChars);
          chunks.push(`${openFence}\n${part}\n${closeFence}`);
        }
        continue;
      }

      const candidate = currentBody ? `${currentBody}\n${line}` : line;
      if (candidate.length <= maxBodyChars) {
        currentBody = candidate;
      } else {
        chunks.push(`${openFence}\n${currentBody}\n${closeFence}`);
        currentBody = line;
      }
    }

    if (currentBody.length > 0) {
      chunks.push(`${openFence}\n${currentBody}\n${closeFence}`);
    }

    return chunks;
  }

  private splitOversizedBlock(block: string, maxChars: number): string[] {
    const slices: string[] = [];
    const effectiveOverlap = Math.min(this.chunkOverlapChars, maxChars - 1);
    const step = Math.max(1, maxChars - Math.max(0, effectiveOverlap));

    for (let start = 0; start < block.length; start += step) {
      const slice = block.slice(start, start + maxChars).trim();
      if (slice.length > 0) {
        slices.push(slice);
      }
    }

    return slices;
  }

  private extractOverlap(text: string): string {
    if (this.chunkOverlapChars <= 0 || text.length <= this.chunkOverlapChars) {
      return '';
    }
    return text.slice(-this.chunkOverlapChars).trim();
  }

  private estimateTokenCount(text: string): number {
    return Math.max(1, Math.ceil(text.length / 4));
  }

  private async loadSavedChunks(fileId: string, chunks: MarkdownChunk[]) {
    const rows = await this.databaseProvider.db
      .select({ id: DocumentChunk.id, chunkIndex: DocumentChunk.chunkIndex, content: DocumentChunk.content, headingPath: DocumentChunk.headingPath, tokenCount: DocumentChunk.tokenCount })
      .from(DocumentChunk)
      .where(eq(DocumentChunk.documentId, fileId));
    const expected = new Map(chunks.map((chunk) => [chunk.chunkIndex, chunk]));
    const completedIndexes = new Set<number>();
    const staleIds: string[] = [];
    for (const row of rows) {
      const chunk = expected.get(row.chunkIndex);
      if (chunk && chunk.content === row.content && chunk.headingPath === row.headingPath && chunk.tokenCount === row.tokenCount) {
        completedIndexes.add(row.chunkIndex);
      } else {
        staleIds.push(row.id);
      }
    }
    if (staleIds.length > 0) {
      await this.databaseProvider.db.delete(DocumentChunk).where(inArray(DocumentChunk.id, staleIds));
    }
    return { completedIndexes };
  }

  private validateVectors(fileId: string, chunks: MarkdownChunk[], vectors: number[][]): void {
    if (vectors.length !== chunks.length) {
      throw new Error(`Embedding count mismatch for document ${fileId}: expected ${chunks.length}, got ${vectors.length}`);
    }
    for (const vector of vectors) {
      if (!Array.isArray(vector) || vector.length !== this.embeddingDimensions || vector.some((value) => !Number.isFinite(value))) {
        throw new UnrecoverableError(`Invalid embedding vector dimensions for document ${fileId}: expected ${this.embeddingDimensions}, got ${Array.isArray(vector) ? vector.length : 'non-array'}`);
      }
    }
  }

  private async persistChunkBatch(
    fileId: string,
    userId: string,
    chunks: MarkdownChunk[],
    vectors: number[][],
    totalChunks: number,
    processedChunks: number,
  ): Promise<void> {
    await this.databaseProvider.db.transaction(async (tx) => {
      await tx.insert(DocumentChunk).values(
        chunks.map((chunk, idx) => ({
          documentId: fileId,
          userId,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          headingPath: chunk.headingPath,
          tokenCount: chunk.tokenCount,
          embedding: vectors[idx],
        })),
      ).onConflictDoUpdate({
        target: [DocumentChunk.documentId, DocumentChunk.chunkIndex],
        set: {
          userId,
          content: sql`excluded.content`,
          headingPath: sql`excluded.heading_path`,
          tokenCount: sql`excluded.token_count`,
          embedding: sql`excluded.embedding`,
          metadata: sql`excluded.metadata`,
        },
      });

      await tx
        .update(DocumentProgress)
        .set({
          processingStage: DocumentProcessingStage.EMBEDDING,
          totalChunks,
          processedChunks,
          updatedAt: new Date(),
        })
        .where(eq(DocumentProgress.documentId, fileId));
    });
  }

  private async upsertProgress(
    documentId: string,
    processingStage: DocumentProcessingStage,
    totalChunks: number,
    processedChunks: number,
  ): Promise<void> {
    await this.databaseProvider.db
      .insert(DocumentProgress)
      .values({
        documentId,
        processingStage,
        totalChunks,
        processedChunks,
      })
      .onConflictDoUpdate({
        target: DocumentProgress.documentId,
        set: {
          processingStage,
          totalChunks,
          processedChunks,
          updatedAt: new Date(),
        },
      });
  }
}
