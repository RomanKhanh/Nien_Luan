import { useCallback, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/endpoints'
import type { OrderStatus } from '@/api/types'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { OrderStatusBadge, Pill } from '@/components/ui/Badges'
import { Button } from '@/components/ui/Button'
import { Field, Textarea } from '@/components/ui/Field'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { OrderMoneySummary } from '@/features/orders/MoneySummary'
import { OrderTimeline } from '@/features/orders/OrderTimeline'
import { formatDateTime, formatPrice } from '@/lib/format'
import { ORDER_NEXT, ORDER_STATUS, ORDER_STATUS_ACTOR, PAYMENT_METHOD } from '@/lib/labels'

const TABS: (OrderStatus | undefined)[] = [
  undefined,
  'PENDING',
  'CONFIRMED',
  'SHIPPING',
  'DELIVERY_FAILED',
  'DELIVERED',
  'CANCELLED',
]

export default function AdminOrdersPage() {
  const [status, setStatus] = useState<OrderStatus | undefined>()
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const params = { status, page, size: 15 }
  const orders = useQuery({
    queryKey: ['admin', 'orders', params],
    queryFn: () => adminApi.orders(params),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <AdminHeader
        title="Đơn hàng"
        description="Xem chi tiết và cập nhật trạng thái đơn theo luồng Chờ xác nhận → Đã giao."
      />
      <div className="card overflow-hidden">
        <div className="flex gap-1.5 overflow-x-auto border-b border-line p-3" role="tablist">
          {TABS.map((t) => (
            <button
              key={t ?? 'ALL'}
              type="button"
              role="tab"
              aria-selected={status === t}
              onClick={() => {
                setStatus(t)
                setPage(0)
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
                status === t ? 'bg-ink text-white' : 'text-ink-2 hover:bg-muted'
              }`}
            >
              {t ? ORDER_STATUS[t].label : 'Tất cả'}
            </button>
          ))}
        </div>
        {orders.isPending ? (
          <PageLoader />
        ) : orders.isError ? (
          <ErrorState message={orders.error.message} onRetry={() => orders.refetch()} />
        ) : orders.data.content.length === 0 ? (
          <EmptyState title="Không có đơn hàng" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead className="bg-muted/60 text-[12.5px] uppercase tracking-[0.04em] text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã đơn</th>
                  <th className="px-4 py-3 font-semibold">Khách hàng</th>
                  <th className="px-4 py-3 font-semibold">Ngày đặt</th>
                  <th className="px-4 py-3 font-semibold">Tổng tiền</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className={`divide-y divide-line ${orders.isPlaceholderData ? 'opacity-60' : ''}`}>
                {orders.data.content.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-semibold">{o.orderCode}</td>
                    <td className="px-4 py-3">
                      <p>{o.customerName}</p>
                      <p className="text-[12.5px] text-ink-muted">{o.customerEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-2">{formatDateTime(o.createdAt)}</td>
                    <td className="px-4 py-3 tabular-nums">{formatPrice(o.totalAmount)}</td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => setSelected(o.id)}>
                        Chi tiết
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {orders.data && (
          <div className="border-t border-line p-4">
            <Pagination page={page} totalPages={orders.data.totalPages} onChange={setPage} />
          </div>
        )}
      </div>
      {selected !== null && <OrderDetailDrawer orderId={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

function OrderDetailDrawer({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const order = useQuery({ queryKey: ['admin', 'order', orderId], queryFn: () => adminApi.order(orderId) })
  const [target, setTarget] = useState<OrderStatus | null>(null)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const toast = useToast()
  const queryClient = useQueryClient()

  const closeTarget = useCallback(() => {
    setTarget(null)
    setNote('')
    setNoteError(null)
  }, [])

  const update = useMutation({
    mutationFn: ({ status, statusNote }: { status: OrderStatus; statusNote?: string }) =>
      adminApi.updateOrderStatus(orderId, status, statusNote),
    onSuccess: (data) => {
      queryClient.setQueryData(['admin', 'order', orderId], data)
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] })
      toast.success(`Đã chuyển đơn sang “${ORDER_STATUS[data.status].label}”`)
      closeTarget()
    },
    onError: (e) => {
      toast.error(e.message)
      closeTarget()
    },
  })

  const o = order.data
  const requiresNote = target === 'DELIVERY_FAILED'

  return (
    <Modal open onClose={onClose} variant="drawer" size="lg" title={o ? `Đơn ${o.orderCode}` : 'Chi tiết đơn'}>
      {order.isPending ? (
        <PageLoader />
      ) : order.isError ? (
        <ErrorState message={order.error.message} />
      ) : (
        o && (
          <div className="space-y-5 text-[14px]">
            <OrderTimeline status={o.status} history={o.statusHistory} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[12.5px] font-semibold text-ink-muted">Người nhận</p>
                <p className="font-semibold">
                  {o.receiverName} · {o.receiverPhone}
                </p>
                <p className="text-ink-2">{o.newAddress ? o.newAddress.fullAddress : o.shippingAddress}</p>
                {o.newAddress && (
                  <p className="mt-0.5 text-[12.5px] text-ink-muted">{`(trước đây: ${o.shippingAddress})`}</p>
                )}
                {o.newAddressPending && (
                  <div className="mt-1.5">
                    <Pill tone="amber">Chưa xác định xã mới</Pill>
                  </div>
                )}
              </div>
              <div>
                <p className="text-[12.5px] font-semibold text-ink-muted">Thanh toán</p>
                <p>{PAYMENT_METHOD[o.paymentMethod]}</p>
                {o.paymentMethod === 'COD' && (
                  <p className={o.codCollectedAt ? 'font-semibold text-success' : 'text-ink-muted'}>
                    {o.codCollectedAt ? `Đã thu tiền COD lúc ${formatDateTime(o.codCollectedAt)}` : 'Chưa thu tiền COD'}
                  </p>
                )}
                <p className="text-ink-muted">Đặt lúc {formatDateTime(o.createdAt)}</p>
                {o.deliveredAt && <p className="text-ink-muted">Đã giao lúc {formatDateTime(o.deliveredAt)}</p>}
              </div>
            </div>
            <ul className="divide-y divide-line rounded-md border border-line">
              {o.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 px-4 py-2.5">
                  <span>
                    {i.productName} × {i.quantity}
                    {i.childName && <span className="block text-[12.5px] text-ink-muted">Cho bé {i.childName}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatPrice(i.subtotal)}</span>
                </li>
              ))}
            </ul>
            <OrderMoneySummary order={o} className="rounded-md border border-line px-4 py-3" />
            <div>
              <p className="mb-2 font-bold">Cập nhật trạng thái</p>
              {ORDER_NEXT[o.status].length === 0 ? (
                <p className="text-ink-muted">Đơn đã ở trạng thái cuối, không đổi được nữa.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {ORDER_NEXT[o.status].map((s) => (
                    <Button
                      key={s}
                      variant={s === 'CANCELLED' ? 'danger-outline' : s === 'DELIVERY_FAILED' ? 'secondary' : 'primary'}
                      onClick={() => {
                        setTarget(s)
                        setNote('')
                        setNoteError(null)
                      }}
                    >
                      {s === 'CANCELLED' ? 'Huỷ đơn' : `Chuyển sang “${ORDER_STATUS[s].label}”`}
                    </Button>
                  ))}
                </div>
              )}
              {o.status === 'SHIPPING' && (
                <p className="mt-2 text-[12.5px] text-ink-muted">
                  Khi đơn “Đã giao”, sản phẩm được gắn cho bé sẽ tự vào hồ sơ kỹ năng của bé.
                </p>
              )}
            </div>
            {o.statusHistory && o.statusHistory.length > 0 && (
              <div>
                <p className="mb-2 font-bold">Lịch sử trạng thái</p>
                <ol className="divide-y divide-line rounded-md border border-line text-[13px]">
                  {o.statusHistory.map((h, idx) => (
                    <li key={`${h.changedAt}-${idx}`} className="px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {h.fromStatus ? `${ORDER_STATUS[h.fromStatus].label} → ` : ''}
                          {ORDER_STATUS[h.toStatus].label}
                        </span>
                        <span className="text-[12px] text-ink-muted">
                          {ORDER_STATUS_ACTOR[h.changedBy]} · {formatDateTime(h.changedAt)}
                        </span>
                      </div>
                      {h.note && <p className="mt-1 text-ink-2">Ghi chú: {h.note}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )
      )}
      <ConfirmDialog
        open={target !== null}
        title={target === 'CANCELLED' ? 'Huỷ đơn hàng?' : 'Xác nhận đổi trạng thái'}
        message={
          <div className="space-y-3">
            <p>
              {target === 'CANCELLED'
                ? 'Sản phẩm sẽ được hoàn kho. Không thể hoàn tác.'
                : `Chuyển đơn sang “${target ? ORDER_STATUS[target].label : ''}”?`}
            </p>
            <Field
              label={requiresNote ? 'Lý do giao thất bại' : 'Ghi chú (tuỳ chọn)'}
              htmlFor="statusNote"
              required={requiresNote}
              error={noteError ?? undefined}
            >
              <Textarea
                id="statusNote"
                maxLength={255}
                placeholder={requiresNote ? 'Ví dụ: Khách không nghe máy…' : 'Ghi chú thêm (nếu có)…'}
                invalid={Boolean(noteError)}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value)
                  setNoteError(null)
                }}
              />
            </Field>
          </div>
        }
        confirmLabel={target === 'CANCELLED' ? 'Huỷ đơn' : 'Xác nhận'}
        tone={target === 'CANCELLED' ? 'danger' : 'primary'}
        loading={update.isPending}
        onConfirm={() => {
          if (!target) return
          const trimmed = note.trim()
          if (requiresNote && !trimmed) {
            setNoteError('Vui lòng nhập lý do giao thất bại')
            return
          }
          update.mutate({ status: target, statusNote: trimmed || undefined })
        }}
        onClose={closeTarget}
      />
    </Modal>
  )
}
