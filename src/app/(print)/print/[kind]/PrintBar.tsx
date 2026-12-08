"use client";

import Link from "next/link";

export function PrintBar({ back }: { back: string }) {
  return (
    <div className="print-bar no-print">
      <Link href={back} className="btn">
        ← Back to Reports
      </Link>
      <span className="lbl">In the print window, choose “Save as PDF” as the printer.</span>
      <button className="btnp" onClick={() => window.print()}>
        Print / Save as PDF
      </button>
    </div>
  );
}
