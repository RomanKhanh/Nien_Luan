import type {
  ComplaintStatus,
  ComplaintType,
  DocumentStatus,
  Gender,
  OrderStatus,
  OrderStatusActor,
  PaymentMethod,
  PaymentStatus,
} from '@/api/types'

type Tone = 'gray' | 'blue' | 'amber' | 'violet' | 'green' | 'red'

// luồng trạng thái theo đề: Chờ xác nhận -> Đã xác nhận -> Đang giao -> Đã giao -> Đã huỷ
export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ xác nhận', tone: 'amber' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'blue' },
  SHIPPING: { label: 'Đang giao', tone: 'violet' },
  DELIVERY_FAILED: { label: 'Giao thất bại', tone: 'amber' },
  DELIVERED: { label: 'Đã giao', tone: 'green' },
  CANCELLED: { label: 'Đã huỷ', tone: 'red' },
}

export const ORDER_FLOW: OrderStatus[] = ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED']

// khớp AdminOrderService.ALLOWED_TRANSITIONS ở backend
export const ORDER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['SHIPPING', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
}

export const ORDER_STATUS_ACTOR: Record<OrderStatusActor, string> = {
  CUSTOMER: 'Khách hàng',
  ADMIN: 'Cửa hàng',
  SYSTEM: 'Hệ thống',
}

export const PAYMENT_METHOD: Record<PaymentMethod, string> = {
  COD: 'Thanh toán khi nhận hàng (COD)',
  MOMO: 'Ví MoMo',
}

export const COMPLAINT_TYPE: Record<ComplaintType, string> = {
  RETURN: 'Trả hàng',
  EXCHANGE: 'Đổi hàng',
  CANCEL: 'Yêu cầu huỷ đơn',
  QUALITY: 'Chất lượng sản phẩm',
  OTHER: 'Khác',
}

export const COMPLAINT_STATUS: Record<ComplaintStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ tiếp nhận', tone: 'amber' },
  PROCESSING: { label: 'Đang xử lý', tone: 'blue' },
  RESOLVED: { label: 'Đã giải quyết', tone: 'green' },
  REJECTED: { label: 'Từ chối', tone: 'red' },
}

// loại yêu cầu được phép theo trạng thái đơn, khớp ComplaintService.ALLOWED_ORDER_STATUSES
export const COMPLAINT_ALLOWED: Record<ComplaintType, OrderStatus[]> = {
  RETURN: ['DELIVERED'],
  EXCHANGE: ['DELIVERED'],
  QUALITY: ['DELIVERED'],
  CANCEL: ['CONFIRMED'],
  OTHER: ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERY_FAILED', 'DELIVERED', 'CANCELLED'],
}

export const GENDER: Record<Gender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
}

// trạng thái tài liệu trong cơ sở tri thức (enum DocumentStatus ở backend)
export const DOCUMENT_STATUS: Record<DocumentStatus, { label: string; tone: Tone }> = {
  // backend đưa tài liệu về UPLOADED khi đọc tệp hoặc tạo embedding lỗi: admin bấm "Lập chỉ mục lại"
  UPLOADED: { label: 'Lỗi xử lý, cần lập chỉ mục lại', tone: 'violet' },
  PROCESSING: { label: 'Đang xử lý', tone: 'amber' },
  INDEXED: { label: 'Đang dùng', tone: 'green' },
  DISABLED: { label: 'Đã tắt', tone: 'red' },
}

// trạng thái thanh toán online (enum PaymentStatus ở backend)
export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ thanh toán', tone: 'amber' },
  SUCCESS: { label: 'Đã thanh toán', tone: 'green' },
  FAILED: { label: 'Thanh toán thất bại', tone: 'red' },
}
