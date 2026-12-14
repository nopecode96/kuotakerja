"use client";

import { Check } from "lucide-react";

type StepProgressProps = {
  currentStep: 1 | 2 | 3 | 4; // 4 = interview confirmed
};

const STEPS = [
  { num: 1, label: "Syarat" },
  { num: 2, label: "Dokumen" },
  { num: 3, label: "Jadwal" },
] as const;

export function StepProgress({ currentStep }: StepProgressProps) {
  return (
    <nav aria-label="Progres Pendaftaran" className="w-full py-3">
      <ol className="flex items-center justify-between gap-2">
        {STEPS.map((step, idx) => {
          const isCompleted = currentStep > step.num;
          const isCurrent = currentStep === step.num;

          return (
            <li key={step.num} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1 flex-1">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    isCompleted
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                        ? "bg-blue-600 text-white ring-4 ring-blue-100"
                        : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : step.num}
                </div>
                <span
                  className={`text-xs font-medium ${
                    isCompleted
                      ? "text-emerald-700"
                      : isCurrent
                        ? "text-blue-700"
                        : "text-slate-500"
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div
                  className={`h-0.5 flex-1 -mt-5 mx-1 rounded ${
                    currentStep > step.num ? "bg-emerald-500" : "bg-slate-200"
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
