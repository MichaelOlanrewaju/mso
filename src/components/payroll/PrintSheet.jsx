import React from "react"
import { PrintHeader } from "../ui/PrintElements"
import { getStation } from "../../config/stations"
import { activeStation } from "../../utils/station"
import { naira } from "../../utils/format"
import { isThirteenth, monthLabel } from "../../utils/payMonth"
import { daysText, groupByRole, nairaInWords } from "../../utils/payroll"

/* Paper only: a pay sheet each person signs when they collect their money. */
export default function PrintSheet({ month, status, people, net, record }) {
  const { primary } = getStation(activeStation()).theme
  const cell = { padding: "5px 6px", borderBottom: "1px solid #CBD4E1", fontSize: 10.5, verticalAlign: "middle" }
  const right = { ...cell, textAlign: "right", whiteSpace: "nowrap" }
  const head = { ...cell, color: primary, fontWeight: 800, borderBottom: `2px solid ${primary}` }
  let n = 0
  return (
    <div className="hidden print:block" style={{ color: "#000" }}>
      <PrintHeader title={isThirteenth(month) ? "13th Month Pay Sheet" : "Staff Pay Sheet"} subtitle={monthLabel(month)} />
      {status !== "APPROVED" && <p style={{ fontSize: 12, fontWeight: 800, color: "#B42318" }}>Not approved. Do not pay from this copy.</p>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>
          <th style={{ ...head, textAlign: "left" }}>No</th><th style={{ ...head, textAlign: "left" }}>Name</th>
          <th style={{ ...head, textAlign: "right" }}>{isThirteenth(month) ? "13th month" : "Basic"}</th>
          {!isThirteenth(month) && <th style={{ ...head, textAlign: "right" }}>Days</th>}
          <th style={{ ...head, textAlign: "right" }}>Shortage</th><th style={{ ...head, textAlign: "right" }}>To pay</th>
          <th style={{ ...head, textAlign: "left", width: "24%", paddingLeft: 14 }}>Signature</th>
        </tr></thead>
        <tbody>
          {groupByRole(people.filter(p => p.net !== 0)).map(g => (
            <React.Fragment key={g.title}>
              <tr><td colSpan={7} style={{ ...cell, fontWeight: 800, paddingTop: 10 }}>{g.title}</td></tr>
              {g.members.map(p => (
                <tr key={p.staffName} style={{ breakInside: "avoid", height: 27 }}>
                  <td style={cell}>{++n}</td><td style={{ ...cell, textTransform: "capitalize", fontWeight: 700 }}>{p.staffName.toLowerCase()}</td>
                  <td style={right}>{naira(p.basicSalary)}</td>
                  {!isThirteenth(month) && <td style={right}>{daysText(p) || "Full"}</td>}
                  <td style={right}>{Number(p.deductions) ? naira(p.deductions) : ""}</td>
                  <td style={{ ...right, fontWeight: 800 }}>{naira(p.net)}</td><td style={{ ...cell, borderLeft: "1px solid #CBD4E1" }} />
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: 14, breakInside: "avoid" }}>
        <div style={{ fontSize: 18, fontWeight: 900, color: primary }}>Total to pay: {naira(net)}</div>
        <div style={{ fontSize: 11.5, marginTop: 2 }}>{nairaInWords(net)}</div>
        <div style={{ display: "flex", gap: 40, marginTop: 40, fontSize: 11 }}>
          {[["Prepared by", record?.preparedBy], ["Approved by", status === "APPROVED" ? record?.approvedBy : ""]].map(([k, v]) => (
            <div key={k} style={{ flex: 1, borderTop: "1px solid #000", paddingTop: 4 }}>{k}{v ? `: ${v}` : ""}</div>
          ))}
        </div>
      </div>
    </div>
  )
}
