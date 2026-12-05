package com.brainblocks.backend.exception;

import java.math.BigDecimal;

/**
 * Phí vận chuyển server tính lúc đặt hàng khác phí khách đã thấy (giỏ hoặc địa chỉ đổi giữa lúc báo giá và lúc đặt).
 * GlobalExceptionHandler trả 409 kèm phí mới để khách xác nhận lại.
 */
public class ShippingFeeChangedException extends RuntimeException {
    private final BigDecimal shippingFee;
    private final BigDecimal subtotal;
    private final BigDecimal totalAmount;

    public ShippingFeeChangedException(String message, BigDecimal shippingFee, BigDecimal subtotal, BigDecimal totalAmount) {
        super(message);
        this.shippingFee = shippingFee;
        this.subtotal = subtotal;
        this.totalAmount = totalAmount;
    }

    public BigDecimal getShippingFee() {
        return shippingFee;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }
}
