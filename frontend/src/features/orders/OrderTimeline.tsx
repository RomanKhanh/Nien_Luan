import type { OrderStatus, OrderStatusHistoryEntry } from '@/api/types'
import { formatDateTime } from '@/lib/format'
import { ORDER_FLOW, ORDER_STATUS } from '@/lib/labels'

const STEP_ICONS = ['📝', '✅', '🚚', '🎁']

function latestEntry(
  history: OrderStatusHistoryEntry[] | undefined,
  toStatus: OrderStatus,
): OrderStatusHistoryEntry | undefined {
  if (!history) return undefined
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].toStatus === toStatus) return history[i]
  }
  return undefined
}

// thanh tiến trình trạng thái đơn: Chờ xác nhận -> Đã xác nhận -> Đang giao -> Đã giao
export function OrderTimeline({
  status,
  history,
}: {
  status: OrderStatus
  history?: OrderStatusHistoryEntry[]
}) {
  if (status === 'CANCELLED') {
    return (
      <p className="rounded-2xl bg-danger-soft px-4 py-3 text-[14px] font-bold text-danger">✕ Đơn hàng đã bị huỷ</p>
    )
  }
  const isFailed = status === 'DELIVERY_FAILED'
  const current = ORDER_FLOW.indexOf(isFailed ? 'SHIPPING' : status)
  const failedEntry = isFailed ? latestEntry(history, 'DELIVERY_FAILED') : undefined

  return (
    <ol className="grid grid-cols-4 gap-1">
      {ORDER_FLOW.map((s, i) => {
        const done = i <= current
        const stepFailed = isFailed && s === 'SHIPPING'
        const entry = done
          ? stepFailed
            ? (failedEntry ?? latestEntry(history, 'SHIPPING'))
            : latestEntry(history, s)
          : undefined
        return (
          <li key={s} className="flex flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={`h-1 flex-1 rounded-full ${i === 0 ? 'invisible' : done ? 'bg-primary' : 'bg-line'}`} />
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border-4 text-[18px] ${
                  stepFailed
                    ? 'border-white bg-warning-soft text-[#B45309] shadow-[0_3px_0_#d97706]'
                    : done
                      ? 'border-white bg-primary text-white shadow-[0_3px_0_#3a22b8]'
                      : 'border-white bg-muted text-ink-faint grayscale'
                } ${i === current ? 'animate-float' : ''}`}
                aria-hidden
              >
                {stepFailed ? '⚠️' : (STEP_ICONS[i] ?? i + 1)}
              </span>
              <span
                className={`h-1 flex-1 rounded-full ${i === ORDER_FLOW.length - 1 ? 'invisible' : i < current ? 'bg-primary' : 'bg-line'}`}
              />
            </div>
            <span
              className={`mt-1.5 text-[12px] font-semibold sm:text-[13px] ${
                stepFailed ? 'text-[#B45309]' : done ? 'text-ink' : 'text-ink-faint'
              }`}
            >
              {stepFailed ? ORDER_STATUS.DELIVERY_FAILED.label : ORDER_STATUS[s].label}
            </span>
            {entry && <span className="mt-0.5 text-[11px] text-ink-muted">{formatDateTime(entry.changedAt)}</span>}
            {stepFailed && failedEntry?.note && (
              <span className="mt-1 rounded-lg bg-warning-soft px-2 py-0.5 text-[11.5px] font-medium text-[#B45309]">
                {failedEntry.note}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
