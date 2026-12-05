package com.brainblocks.backend.service.complaint;

import com.brainblocks.backend.entity.Order;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.*;

class ComplaintRequestWindowTest {
    @Test
    void acceptsExactDeadlineAndRejectsMissingOrExpiredDeliveryTime() {
        var policy = new ComplaintRequestWindow(7);
        var delivered = LocalDateTime.of(2026, 1, 1, 12, 0);
        var order = Order.builder().deliveredAt(delivered).build();
        assertThat(policy.deadline(order)).isEqualTo(delivered.plusDays(7));
        assertThatCode(() -> policy.validate(order, delivered.plusDays(7))).doesNotThrowAnyException();
        assertThatThrownBy(() -> policy.validate(order, delivered.plusDays(7).plusNanos(1)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Đã quá hạn 7 ngày kể từ khi nhận hàng để gửi yêu cầu đổi, trả hoặc khiếu nại chất lượng");
        order.setDeliveredAt(null);
        assertThat(policy.deadline(order)).isNull();
        assertThatThrownBy(() -> policy.validate(order, delivered)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void honorsConfiguredWindowAndRejectsInvalidConfiguration() {
        var delivered = LocalDateTime.of(2026, 1, 1, 12, 0);
        assertThat(new ComplaintRequestWindow(3).deadline(Order.builder().deliveredAt(delivered).build()))
                .isEqualTo(delivered.plusDays(3));
        assertThatThrownBy(() -> new ComplaintRequestWindow(0)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new ComplaintRequestWindow(-1)).isInstanceOf(IllegalStateException.class);
    }
}
