import React, { Suspense } from 'react';
import { TerminalWorkspace } from '@/components/TerminalWorkspace';

export default function TradePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-black text-sm text-[#8b8988]">
          Loading Zapline Trading Terminal...
        </div>
      }
    >
      <TerminalWorkspace />
    </Suspense>
  );
}
