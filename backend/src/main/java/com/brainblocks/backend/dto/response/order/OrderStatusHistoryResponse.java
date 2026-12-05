package com.brainblocks.backend.dto.response.order;
import com.brainblocks.backend.enums.OrderStatus;
import java.time.LocalDateTime;

public record OrderStatusHistoryResponse(OrderStatus fromStatus, OrderStatus toStatus,
                                         String changedBy, String note, LocalDateTime changedAt) {}
