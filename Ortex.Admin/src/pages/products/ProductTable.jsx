import RecordLink from "../../components/ui/RecordLink"
import { Package, Pencil, EyeOff } from "../../components/ui/Icons"
import { PhoneCard } from "../../components/sales/ListParts"
import { PRODUCT_STATUS } from "../../data/domain/schema"
import { round2 } from "../../lib/format"

import { RoundButton, Card, CardHeader, Money, SortTh, Badge } from "../../components/ui/Ui"

export default function ProductTable({
  rows,
  sort,
  onSort,
  onView,
  onEdit,
  title,
  action,
}) {
  return (
    <Card className="overflow-hidden">
    {(title || action) && <CardHeader title={title} action={action} />}
    <>
<div className="sm:hidden">
{rows.map((p) => (
  <PhoneCard
    key={p.id}
    onOpen={() => onView(p)}
    avatar={p.images && p.images.length > 0 ? <img src={p.images[0]} alt="" className="h-10 w-10 flex-none rounded-lg border border-border bg-muted object-cover" /> : <div className="flex h-10 w-10 flex-none items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground"><Package className="h-5 w-5" /></div>}
    title={p.name}
    sub={[p.category, p.sku].filter(Boolean).join(" · ")}
    amount={<Money value={p.basePrice} />}
    amountSub={`GST ${p.gstRate}%`}
    status={<Badge tone={p.status === "active" ? "ok" : p.status === "archived" ? "warning" : "muted"}>{PRODUCT_STATUS.find((x) => x.id === p.status)?.label || p.status}</Badge>}
    next={p.showOnWebsite === false ? "Off website" : null}
    actions={
      <RoundButton tone="primary" aria-label={"Edit " + p.name} onClick={() => onEdit(p)}>
        <Pencil variant="Bold" className="h-[18px] w-[18px]" />
      </RoundButton>
    }
  />
))}
</div>
<div className="relative hidden overflow-x-auto sm:block">
      <table className="stick-actions w-full text-left">
        <thead className="v2-head">
          <tr>
            <SortTh sortKey="name" sort={sort} onSort={onSort}>Product</SortTh>
            <SortTh sortKey="category" sort={sort} onSort={onSort}>Category</SortTh>
            <SortTh sortKey="hsn" sort={sort} onSort={onSort} className="max-[1240px]:hidden">HSN</SortTh>
            <SortTh sortKey="basePrice" sort={sort} onSort={onSort} align="right">Base price</SortTh>
            <SortTh sortKey="margin" sort={sort} onSort={onSort} align="right" className="max-[1240px]:hidden">Margin</SortTh>
            <SortTh sortKey="gstRate" sort={sort} onSort={onSort} align="right" className="max-[1240px]:hidden">GST</SortTh>
            <SortTh sortKey="status" sort={sort} onSort={onSort}>Status</SortTh>
            <th><span className="sr-only">Edit</span></th>
          </tr>
        </thead>
        <tbody className="v2-body">
          {rows.map((p) => {
            // No cost price, no margin to speak of: "-" rather than a 100% that isn't.
            const costed = Number(p.costPrice) > 0
            const margin = round2(p.basePrice - p.costPrice)
            const marginPct = p.basePrice ? Math.round((margin / p.basePrice) * 100) : 0
            return (
              <tr
                key={p.id}
                className="v2-row"
                tabIndex={0}
                onClick={() => onView(p)}
                onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onView(p)}
              >
                <td>
                  <div className="flex items-center gap-3">
                    {p.images && p.images.length > 0 ? (
                      <img
                        src={p.images[0]}
                        alt={p.name}
                        className="h-10 w-10 rounded-lg object-cover bg-muted border border-border flex-shrink-0 animate-in fade-in duration-300"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0 text-muted-foreground">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <RecordLink kind="product" id={p.id} className="font-medium text-foreground">{p.name}</RecordLink>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{p.sku || "-"} · MOQ {p.moq}</span>
                        {p.showOnWebsite === false && (
                          <span className="inline-flex items-center gap-1 text-warning-text" title="Not listed on the website">
                            <EyeOff variant="Linear" className="h-3.5 w-3.5" /> Off website
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="text-muted-foreground">{p.category}</td>
                <td className="tabular text-muted-foreground max-[1240px]:hidden">{p.hsn || "-"}</td>
                <td className="text-right font-semibold text-foreground">
                  <Money value={p.basePrice} />
                </td>
                <td className="text-right max-[1240px]:hidden">
                  {costed ? <span className={margin > 0 ? "font-medium text-success-text" : "text-muted-foreground"}>{marginPct}%</span> : <span className="text-subtle-foreground">-</span>}
                </td>
                <td className="text-right tabular text-muted-foreground max-[1240px]:hidden">{p.gstRate}%</td>
                <td>
                  <Badge tone={p.status === "active" ? "ok" : p.status === "archived" ? "warning" : "muted"}>{PRODUCT_STATUS.find((x) => x.id === p.status)?.label || p.status}</Badge>
                </td>
                <td>
                  <div className="flex justify-end">
                    <RoundButton tone="primary" aria-label={"Edit " + p.name} onClick={(e) => { e.stopPropagation(); onEdit(p) }}>
                      <Pencil variant="Bold" className="h-[18px] w-[18px]" />
                    </RoundButton>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
</>
    </Card>
  )
}
