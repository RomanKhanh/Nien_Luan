package com.brainblocks.backend.dto.request.order;

import com.brainblocks.backend.enums.OrderStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateOrderStatusRequest(@NotNull OrderStatus status,
                                       @Size(max = 255) String note) {
    public UpdateOrderStatusRequest(OrderStatus status) {
        this(status, null);
    }
}
