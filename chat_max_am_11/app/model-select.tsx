"use client";
import type { ProviderId } from "@/lib/providers";

export type ModelChoice = { id: ProviderId; label: string };
export default function ModelSelect({ models, value, disabled, onChange }: { models: ModelChoice[]; value: string; disabled: boolean; onChange: (id: ProviderId) => void }) {
  return <label><span>Model</span><select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as ProviderId)}>{models.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label>;
}
