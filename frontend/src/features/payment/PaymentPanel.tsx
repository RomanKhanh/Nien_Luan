import { useQuery } from '@tanstack/react-query'
import { paymentApi } from '@/api/endpoints'
import type { Order } from '@/api/types'
import { Pill } from '@/components/ui/Badges'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/States'
import { useToast } from '@/components/ui/Toast'
import { formatDateTime } from '@/lib/format'
import { PAYMENT_STATUS } from '@/lib/labels'
import { paymentKey, usePayWithMomo, useSyncMomoStatus } from './usePayWithMomo'

// Trạng thái và thao tác thanh toán MoMo trong trang chi tiết đơn.
export function PaymentPanel({ order }: { order: Order }) {
  const toast = useToast()
  const payment = useQuery({
    queryKey: paymentKey(order.id),
    queryFn: () => paymentApi.status(order.id),
    // vừa từ MoMo quay về: IPN có thể tới chậm vài giây nên hỏi lại khi còn chờ
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 5000 : false),
  })
  const pay = usePayWithMomo()
  const sync = useSyncMomoStatus()

  if (payment.isPending) return <Skeleton className="h-24" />

  // null = chưa từng tạo link thanh toán
  const status = payment.data?.status ?? 'PENDING'
  const paid = status === 'SUCCESS'
  const canPay = !paid && order.status !== 'CANCELLED'
  const label = PAYMENT_STATUS[status]

  return (
    <section
      className={`card p-5 text-[14px] ${paid ? 'border-[#BFE6CD] bg-success-soft/60' : 'border-[#f4c9de] bg-[#fdf1f7]'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-[19px] font-extrabold">
          <MomoMark /> Thanh toán MoMo
        </h2>
        {payment.isError ? <Pill tone="gray">Chưa rõ trạng thái</Pill> : <Pill tone={label.tone}>{label.label}</Pill>}
      </div>
      {payment.isError ? (
        <p className="mt-2 text-ink-muted">Không tải được trạng thái thanh toán: {payment.error.message}</p>
      ) : paid ? (
        <p className="mt-2 text-ink-2">
          Đã thanh toán lúc <b>{formatDateTime(payment.data?.paidAt)}</b>
          {payment.data?.transactionId && (
            <>
              {' '}
              · mã giao dịch <b>{payment.data.transactionId}</b>
            </>
          )}
          {/* trả qua link MoMo mở từ trước khi huỷ: PaymentService báo admin hoàn tiền */}
          {order.status === 'CANCELLED' && (
            <span className="mt-1 block font-semibold">
              Đơn đã huỷ nên khoản tiền này sẽ được BrainBlocks hoàn lại vào ví MoMo của bạn.
            </span>
          )}
        </p>
      ) : order.status === 'CANCELLED' ? (
        <p className="mt-2 text-ink-muted">Đơn đã huỷ nên không cần thanh toán.</p>
      ) : (
        <p className="mt-2 text-ink-2">
          {status === 'FAILED'
            ? 'Lần thanh toán trước không thành công. Bạn có thể thanh toán lại.'
            : 'Đơn đang chờ thanh toán. Nếu bạn vừa trả tiền qua MoMo, hãy kiểm tra trạng thái giao dịch.'}
          {order.paymentDeadline && (
            <span className="mt-1 block font-semibold">
              Vui lòng thanh toán trước {formatDateTime(order.paymentDeadline)}, quá hạn đơn sẽ tự huỷ và sản phẩm được
              đưa lại vào giỏ hàng.
            </span>
          )}
        </p>
      )}
      {canPay && (
        <Button
          block
          className="mt-4 !bg-[#a50064] !shadow-[0_4px_0_#73003f] hover:!bg-[#8d0055]"
          loading={pay.isPending}
          disabled={sync.isPending}
          onClick={() => pay.mutate(order.id, { onError: (e) => toast.error(e.message) })}
        >
          {status === 'FAILED' ? 'Thanh toán lại bằng MoMo' : 'Thanh toán bằng MoMo'}
        </Button>
      )}
      {payment.data?.status === 'PENDING' && (
        <Button
          block
          variant="secondary"
          className="mt-3"
          loading={sync.isPending}
          disabled={pay.isPending}
          onClick={() => sync.mutate(order.id, {
            onSuccess: (data) => {
              if (data.status === 'PENDING') toast.info('Giao dịch MoMo vẫn đang chờ xác nhận.')
            },
            onError: (error) => toast.error(error.message),
          })}
        >
          Kiểm tra thanh toán
        </Button>
      )}
    </section>
  )
}

// ô vuông hồng chữ "mo mo" gợi nhận diện ví MoMo (tự vẽ, không dùng logo chính thức)
export function MomoMark({ className = 'h-7 w-7 text-[9px]' }: { className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-lg bg-[#a50064] font-sans font-extrabold leading-[1] text-white ${className}`}
      aria-hidden
    >
      <span className="text-center">
        mo
        <br />
        mo
      </span>
    </span>
  )
}
