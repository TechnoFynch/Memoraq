import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { DocumentProcessingStage, DocumentStatus } from '@/types';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { ReactNode } from 'react';

const statusConfig: Record<
  DocumentStatus,
  { label: string; variant: BadgeVariant; icon: ReactNode }
> = {
  uploaded: {
    label: 'Uploaded',
    variant: 'default',
    icon: <UploadCloud className="h-3 w-3" />,
  },
  queued: {
    label: 'Waiting',
    variant: 'warning',
    icon: <Clock className="h-3 w-3" />,
  },
  processing: {
    label: 'Preparing',
    variant: 'accent',
    icon: <Loader2 className="h-3 w-3 animate-spin" />,
  },
  parsed: {
    label: 'Almost ready',
    variant: 'info',
    icon: <FileCheck2 className="h-3 w-3" />,
  },
  processed: {
    label: 'Ready',
    variant: 'success',
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  failed: {
    label: 'Needs attention',
    variant: 'error',
    icon: <AlertCircle className="h-3 w-3" />,
  },
};

const stageLabels: Record<DocumentProcessingStage, string> = {
  pending: 'Waiting',
  parsing: 'Reading file',
  chunking: 'Preparing text',
  embedding: 'Making searchable',
  completed: 'Ready',
};

export function StatusIndicator({
  status,
  stage,
}: {
  status: DocumentStatus;
  stage?: DocumentProcessingStage;
}) {
  const cfg = statusConfig[status];
  const showStage =
    status === 'processing' && stage && stage !== 'pending' && stage !== 'completed';

  return (
    <Badge variant={cfg.variant}>
      {cfg.icon}
      <span>{showStage ? `${cfg.label} · ${stageLabels[stage]}` : cfg.label}</span>
    </Badge>
  );
}

export function getStageLabel(stage: DocumentProcessingStage): string {
  return stageLabels[stage];
}
