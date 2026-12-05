package com.brainblocks.backend.service.order;

import com.brainblocks.backend.entity.Order;
import com.brainblocks.backend.entity.OrderStatusHistory;
import com.brainblocks.backend.enums.OrderStatus;
import com.brainblocks.backend.enums.PaymentMethod;
import com.brainblocks.backend.repository.OrderStatusHistoryRepository;
import lombok.RequiredArgsConstructor;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class OrderStatusRecorder {
    private final OrderStatusHistoryRepository repository;

    @Transactional
    public void recordCreated(Order order) {
        record(order, null, OrderStatus.PENDING, "CUSTOMER", null);
    }

    // Ghi trạng thái và lịch sử trong cùng giao dịch của đơn.
    @Transactional
    public void change(Order order, OrderStatus target, String changedBy, String note) {
        OrderStatus previous = order.getStatus();
        order.setStatus(target);
        if (target == OrderStatus.DELIVERED) {
            LocalDateTime now = LocalDateTime.now();
            order.setDeliveredAt(now);
            order.setCodCollectedAt(order.getPaymentMethod() == PaymentMethod.COD ? now : null);
        }
        record(order, previous, target, changedBy, note);
    }

    private void record(Order order, OrderStatus previous, OrderStatus target, String changedBy, String note) {
        var historyEntries = order.getStatusHistory();
        // Nạp danh sách trước INSERT để không đọc lại và thêm trùng bản ghi vừa tạo.
        Hibernate.initialize(historyEntries);
        OrderStatusHistory history = repository.save(OrderStatusHistory.builder()
                .order(order).fromStatus(previous).toStatus(target).changedBy(changedBy).note(note).build());
        historyEntries.add(history);
    }
}
