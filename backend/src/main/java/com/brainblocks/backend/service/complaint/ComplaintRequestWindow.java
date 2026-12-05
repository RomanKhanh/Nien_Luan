package com.brainblocks.backend.service.complaint;

import com.brainblocks.backend.entity.Order;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.time.LocalDateTime;

@Component
public class ComplaintRequestWindow {
    private final int windowDays;

    public ComplaintRequestWindow(@Value("${app.complaint.request-window-days:7}") int windowDays) {
        if (windowDays < 1) {
            throw new IllegalStateException("app.complaint.request-window-days must be >= 1, got " + windowDays);
        }
        this.windowDays = windowDays;
    }

    public LocalDateTime deadline(Order order) {
        return order.getDeliveredAt() == null ? null : order.getDeliveredAt().plusDays(windowDays);
    }

    public void validate(Order order, LocalDateTime now) {
        LocalDateTime deadline = deadline(order);
        if (deadline == null || now.isAfter(deadline)) {
            throw new IllegalArgumentException("Đã quá hạn " + windowDays
                    + " ngày kể từ khi nhận hàng để gửi yêu cầu đổi, trả hoặc khiếu nại chất lượng");
        }
    }
}
