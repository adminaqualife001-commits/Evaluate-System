"use client";

import { useTransition } from "react";
import { setAttendance } from "@/lib/actions";

export function AttendanceBox({ trainingId, people }: { trainingId: string; people: { id: string; name: string; attended: boolean }[] }) {
  const [pending, start] = useTransition();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, opacity: pending ? 0.6 : 1 }}>
      <div className="cap">Attended (tick who came)</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {people.map((p) => (
          <label key={p.id} className="check">
            <input
              type="checkbox"
              defaultChecked={p.attended}
              onChange={(e) => {
                const v = e.target.checked;
                start(() => setAttendance(trainingId, p.id, v));
              }}
            />{" "}
            {p.name}
            {!p.attended && <span className="lbl small">(absent)</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
