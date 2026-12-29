import {
  BoxIcon,
  FunctionSquareIcon,
  HashIcon,
  PackageIcon,
  VariableIcon,
  WorkflowIcon,
} from "lucide-react";
import type { GoEntryKind } from "@/lib/go-docs-types";
import { cn } from "@/lib/utils";

const KIND_ICONS = {
  package: PackageIcon,
  type: BoxIcon,
  func: FunctionSquareIcon,
  method: WorkflowIcon,
  constant: HashIcon,
  variable: VariableIcon,
} satisfies Record<GoEntryKind, typeof PackageIcon>;

export function GoKindIcon({ kind, className }: { kind: GoEntryKind; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return <Icon className={cn("size-[18px]", className)} strokeWidth={1.9} aria-hidden="true" />;
}
