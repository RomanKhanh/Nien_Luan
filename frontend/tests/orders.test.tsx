import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Order, OrderStatus, OrderSummary } from '@/api/types'
import { OrderTimeline } from '@/features/orders/OrderTimeline'
import AdminOrdersPage from '@/pages/admin/OrdersPage'
import OrderDetailPage from '@/pages/orders/OrderDetailPage'
import OrdersPage from '@/pages/orders/OrdersPage'
import { loginAs, mockApi, renderWithApp } from './helpers'

const me = { id: 1, fullName: 'Phụ Huynh A', email: 'a@test.vn', createdAt: '2025-01-01T00:00:00' }

function order(id: number, status: OrderStatus, over: Partial<Order> = {}): Order {
  return {
    id,
    orderCode: `BB${id}`,
    receiverName: 'Phụ Huynh A',
    receiverPhone: '0901234567',
    shippingAddress: '12 Lê Lợi, Quận 1, TP Hồ Chí Minh',
    address: null,
    newAddress: null,
    newAddressPending: false,
    subtotal: 400000,
    shippingFee: 30000,
    shippingZone: null,
    shippingZoneLabel: null,
    shippingLane: null,
    shippingLaneLabel: null,
    islandSurcharge: 0,
    parcelCount: 1,
    shippingDiscount: 0,
    discountAmount: 0,
    totalAmount: 430000,
    status,
    paymentMethod: 'COD',
    cancelledByCustomer: false,
    paymentDeadline: null,
    deliveredAt: null,
    codCollectedAt: null,
    returnRequestDeadline: null,
    statusHistory: [],
    items: [
      { id: 1, productId: 101, productName: 'Bộ lắp ráp Robot', quantity: 2, unitPrice: 200000, subtotal: 400000, childProfileId: null, childName: null },
    ],
    createdAt: '2026-11-01T10:00:00',
    ...over,
  }
}

describe('Lịch sử đơn hàng', () => {
  it('chưa có đơn: trạng thái trống và nút mua sắm', async () => {
    mockApi({ 'GET /me': { data: me }, 'GET /orders': { data: [] } })
    loginAs()
    renderWithApp(<OrdersPage />, { route: '/orders', path: '/orders' })
    expect(await screen.findByText('Bạn chưa có đơn hàng nào')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mua sắm ngay' })).toHaveAttribute('href', '/products')
  })

  it('đếm số đơn theo từng trạng thái trên tab và lọc khi chọn tab', async () => {
    mockApi({
      'GET /me': { data: me },
      'GET /orders': { data: [order(1, 'PENDING'), order(2, 'DELIVERED'), order(3, 'DELIVERED')] },
    })
    loginAs()
    renderWithApp(<OrdersPage />, { route: '/orders', path: '/orders' })
    expect(await screen.findByRole('tab', { name: 'Tất cả (3)' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Đã giao (2)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Đang giao' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Đã giao (2)' }))
    expect(screen.queryByRole('link', { name: /BB1/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /BB[23]/ })).toHaveLength(2)
  })

  it('tab không có đơn: báo không có đơn ở trạng thái này', async () => {
    mockApi({ 'GET /me': { data: me }, 'GET /orders': { data: [order(1, 'PENDING')] } })
    loginAs()
    renderWithApp(<OrdersPage />, { route: '/orders', path: '/orders' })
    await userEvent.setup().click(await screen.findByRole('tab', { name: 'Đã huỷ' }))
    expect(screen.getByText('Không có đơn ở trạng thái này')).toBeInTheDocument()
  })
})

describe('Chi tiết đơn hàng', () => {
  const renderDetail = (state?: object) =>
    renderWithApp(<OrderDetailPage />, { route: { pathname: '/orders/5', state }, path: '/orders/:id' })

  it('vừa đặt xong (được chuyển từ checkout): hiện banner đặt hàng thành công', async () => {
    mockApi({ 'GET /me': { data: me }, 'GET /orders/5': { data: order(5, 'PENDING') }, 'GET /reviews/mine': { data: [] } })
    loginAs()
    renderDetail({ placed: true })
    expect(await screen.findByText('Đặt hàng thành công!')).toBeInTheDocument()
  })

  it('mở thẳng URL đơn cũ: không hiện banner đặt hàng thành công', async () => {
    mockApi({ 'GET /me': { data: me }, 'GET /orders/5': { data: order(5, 'PENDING') }, 'GET /reviews/mine': { data: [] } })
    loginAs()
    renderDetail()
    await screen.findByText('Bộ lắp ráp Robot', { exact: false })
    expect(screen.queryByText('Đặt hàng thành công!')).not.toBeInTheDocument()
  })

  it('đơn chờ xác nhận: huỷ được sau khi xác nhận, gọi PATCH /orders/{id}/cancel và cập nhật trạng thái', async () => {
    const calls = mockApi({
      'GET /me': { data: me },
      'GET /orders/5': { data: order(5, 'PENDING') },
      'GET /reviews/mine': { data: [] },
      'PATCH /orders/5/cancel': { data: order(5, 'CANCELLED', { cancelledByCustomer: true }) },
    })
    loginAs()
    renderDetail()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Huỷ đơn hàng' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Huỷ đơn hàng này?')
    await user.click(within(dialog).getByRole('button', { name: 'Huỷ đơn' }))
    expect(await screen.findByText('Đã huỷ đơn hàng, sản phẩm đã được đưa lại vào giỏ hàng')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'PATCH' && c.url === '/orders/5/cancel')).toBe(true)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Huỷ đơn hàng' })).not.toBeInTheDocument())
  })

  it.each(['CONFIRMED', 'SHIPPING', 'DELIVERY_FAILED', 'DELIVERED'] as OrderStatus[])(
    'đơn %s: không có nút huỷ',
    async (status) => {
      mockApi({ 'GET /me': { data: me }, 'GET /orders/5': { data: order(5, status) }, 'GET /reviews/mine': { data: [] } })
      loginAs()
      renderDetail()
      await screen.findByText('Bộ lắp ráp Robot', { exact: false })
      expect(screen.queryByRole('button', { name: 'Huỷ đơn hàng' })).not.toBeInTheDocument()
    },
  )

  it('khách tự huỷ đơn: không hiện nút huỷ và không cho gửi phản hồi', async () => {
    mockApi({
      'GET /me': { data: me },
      'GET /orders/5': { data: order(5, 'CANCELLED', { cancelledByCustomer: true }) },
      'GET /reviews/mine': { data: [] },
    })
    loginAs()
    renderDetail()
    await screen.findByText('Bộ lắp ráp Robot', { exact: false })
    expect(screen.queryByRole('button', { name: 'Huỷ đơn hàng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /phản hồi|khiếu nại|yêu cầu/i })).not.toBeInTheDocument()
  })

  it('huỷ bị backend từ chối (đơn vừa chuyển sang đang giao): hiện lỗi đã dịch', async () => {
    mockApi({
      'GET /me': { data: me },
      'GET /orders/5': { data: order(5, 'PENDING') },
      'GET /reviews/mine': { data: [] },
      'PATCH /orders/5/cancel': { status: 400, message: "Can't cancel this order because it is already SHIPPING" },
    })
    loginAs()
    renderDetail()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Huỷ đơn hàng' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Huỷ đơn' }))
    expect(await screen.findByText('Không thể huỷ đơn ở trạng thái SHIPPING')).toBeInTheDocument()
  })

  it('đơn của người khác / không tồn tại (404): báo không tìm thấy', async () => {
    mockApi({ 'GET /me': { data: me }, 'GET /orders/5': { status: 404, message: 'Order not found' }, 'GET /reviews/mine': { data: [] } })
    loginAs()
    renderDetail()
    expect(await screen.findByText('Không tìm thấy đơn hàng')).toBeInTheDocument()
  })

  it('timeline hiển thị trạng thái Giao thất bại kèm lý do và bình thường lại khi giao lại', () => {
    const history = [
      { fromStatus: null, toStatus: 'PENDING' as const, changedBy: 'CUSTOMER' as const, note: null, changedAt: '2026-11-01T10:00:00' },
      { fromStatus: 'PENDING' as const, toStatus: 'CONFIRMED' as const, changedBy: 'ADMIN' as const, note: null, changedAt: '2026-11-01T11:00:00' },
      { fromStatus: 'CONFIRMED' as const, toStatus: 'SHIPPING' as const, changedBy: 'ADMIN' as const, note: null, changedAt: '2026-11-02T08:00:00' },
      { fromStatus: 'SHIPPING' as const, toStatus: 'DELIVERY_FAILED' as const, changedBy: 'ADMIN' as const, note: 'Khách không nghe máy', changedAt: '2026-11-02T15:30:00' },
    ]
    const { unmount } = renderWithApp(<OrderTimeline status="DELIVERY_FAILED" history={history} />)
    expect(screen.getByText('Giao thất bại')).toBeInTheDocument()
    expect(screen.getByText('Khách không nghe máy')).toBeInTheDocument()
    expect(screen.getByText('⚠️')).toBeInTheDocument()
    unmount()

    renderWithApp(
      <OrderTimeline
        status="SHIPPING"
        history={[
          ...history,
          { fromStatus: 'DELIVERY_FAILED', toStatus: 'SHIPPING', changedBy: 'ADMIN', note: 'Giao lại ca chiều', changedAt: '2026-11-03T14:00:00' },
        ]}
      />,
    )
    expect(screen.getByText('Đang giao')).toBeInTheDocument()
    expect(screen.queryByText('Khách không nghe máy')).not.toBeInTheDocument()
  })

  it('đơn đã giao quá hạn returnRequestDeadline: ẩn lựa chọn đổi/trả/chất lượng và hiện giải thích', async () => {
    mockApi({
      'GET /me': { data: me },
      'GET /orders/5': {
        data: order(5, 'DELIVERED', {
          deliveredAt: '2026-10-20T10:00:00',
          returnRequestDeadline: '2026-10-27T10:00:00',
        }),
      },
      'GET /reviews/mine': { data: [] },
    })
    loginAs()
    renderDetail()
    const user = userEvent.setup()
    expect(await screen.findByText(/Đã nhận hàng lúc/)).toBeInTheDocument()
    expect(screen.getByText(/Hạn gửi yêu cầu đổi\/trả:/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yêu cầu đổi / trả · khiếu nại' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Đã quá hạn gửi yêu cầu đổi, trả hoặc khiếu nại chất lượng/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Loại yêu cầu' })).toHaveTextContent('Khác')
  })

  it('hiển thị địa chỉ mới kèm dòng "(trước đây: ...)", mức tuyến và phụ phí hải đảo khi đơn có newAddress', async () => {
    mockApi({
      'GET /me': { data: me },
      'GET /orders/5': {
        data: order(5, 'PENDING', {
          shippingAddress: '12 Lê Lợi, Phường Bến Nghé, Quận 1, TP Hồ Chí Minh',
          newAddress: {
            provinceCode: 79,
            provinceName: 'TP Hồ Chí Minh',
            wardCode: 26734,
            wardName: 'Phường Sài Gòn',
            fullAddress: '12 Lê Lợi, Phường Sài Gòn, TP Hồ Chí Minh',
          },
          shippingLane: 'INTRA_REGION',
          shippingLaneLabel: 'Nội miền',
          islandSurcharge: 30000,
          shippingFee: 52000,
          totalAmount: 452000,
        }),
      },
      'GET /reviews/mine': { data: [] },
    })
    loginAs()
    renderDetail()
    expect(await screen.findByText('12 Lê Lợi, Phường Sài Gòn, TP Hồ Chí Minh')).toBeInTheDocument()
    expect(screen.getByText('(trước đây: 12 Lê Lợi, Phường Bến Nghé, Quận 1, TP Hồ Chí Minh)')).toBeInTheDocument()
    expect(screen.getByText('Phí vận chuyển · Nội miền')).toBeInTheDocument()
    expect(screen.getByText('Phụ phí hải đảo')).toBeInTheDocument()
  })
})

describe('Quản trị đơn hàng (Admin)', () => {
  const summary: OrderSummary = {
    id: 5,
    orderCode: 'BB5',
    customerName: 'Phụ Huynh A',
    customerEmail: 'a@test.vn',
    subtotal: 400000,
    shippingFee: 30000,
    totalAmount: 430000,
    status: 'SHIPPING',
    paymentMethod: 'COD',
    createdAt: '2026-11-01T10:00:00',
  }

  it('admin chọn Giao thất bại mà chưa nhập lý do thì không gọi API, nhập lý do mới gửi PATCH', async () => {
    const calls = mockApi({
      'GET /me': { data: { ...me, role: 'ADMIN' } },
      'GET /admin/orders': {
        data: { content: [summary], page: 0, size: 15, totalElements: 1, totalPages: 1 },
      },
      'GET /admin/orders/5': {
        data: order(5, 'SHIPPING', {
          statusHistory: [
            { fromStatus: null, toStatus: 'PENDING', changedBy: 'CUSTOMER', note: null, changedAt: '2026-11-01T10:00:00' },
            { fromStatus: 'PENDING', toStatus: 'CONFIRMED', changedBy: 'ADMIN', note: null, changedAt: '2026-11-01T11:00:00' },
            { fromStatus: 'CONFIRMED', toStatus: 'SHIPPING', changedBy: 'ADMIN', note: null, changedAt: '2026-11-02T08:00:00' },
          ],
        }),
      },
      'PATCH /admin/orders/5/status': (call) => ({
        data: order(5, 'DELIVERY_FAILED', {
          statusHistory: [
            { fromStatus: 'SHIPPING', toStatus: 'DELIVERY_FAILED', changedBy: 'ADMIN', note: (call.body as { note?: string })?.note ?? null, changedAt: '2026-11-02T16:00:00' },
          ],
        }),
      }),
    })
    loginAs('ADMIN')
    renderWithApp(<AdminOrdersPage />, { route: '/admin/orders', path: '/admin/orders' })

    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Chi tiết' }))
    await user.click(await screen.findByRole('button', { name: /Chuyển sang “Giao thất bại”/ }))

    const dialogs = await screen.findAllByRole('dialog')
    const confirmDialog = dialogs[dialogs.length - 1]
    await user.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận' }))

    expect(await within(confirmDialog).findByText('Vui lòng nhập lý do giao thất bại')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'PATCH' && c.url === '/admin/orders/5/status')).toBe(false)

    await user.type(within(confirmDialog).getByLabelText(/Lý do giao thất bại/), 'Khách không nghe máy')
    await user.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận' }))

    await waitFor(() => {
      const patchCall = calls.find((c) => c.method === 'PATCH' && c.url === '/admin/orders/5/status')
      expect(patchCall?.body).toEqual({ status: 'DELIVERY_FAILED', note: 'Khách không nghe máy' })
    })
  })

  it('admin xem chi tiết đơn: hiện nhãn "Chưa xác định xã mới" khi newAddressPending=true', async () => {
    mockApi({
      'GET /me': { data: { ...me, role: 'ADMIN' } },
      'GET /admin/orders': {
        data: { content: [summary], page: 0, size: 15, totalElements: 1, totalPages: 1 },
      },
      'GET /admin/orders/5': {
        data: order(5, 'PENDING', {
          shippingAddress: '12 Lê Lợi, Phường Bến Nghé, Quận 1, TP Hồ Chí Minh',
          newAddress: null,
          newAddressPending: true,
        }),
      },
    })
    loginAs('ADMIN')
    renderWithApp(<AdminOrdersPage />, { route: '/admin/orders', path: '/admin/orders' })
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Chi tiết' }))
    expect(await screen.findByText('Chưa xác định xã mới')).toBeInTheDocument()
    expect(screen.getByText('12 Lê Lợi, Phường Bến Nghé, Quận 1, TP Hồ Chí Minh')).toBeInTheDocument()
  })
})
