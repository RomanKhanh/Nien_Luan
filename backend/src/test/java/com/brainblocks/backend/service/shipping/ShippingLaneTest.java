package com.brainblocks.backend.service.shipping;

import com.brainblocks.backend.enums.ShippingLane;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ShippingLaneTest {
    @Test
    void classifiesOldProvincesInBothDirections() {
        assertLane(92, 92, ShippingLane.INTRA_PROVINCE);
        assertLane(92, 94, ShippingLane.INTRA_REGION);
        assertLane(92, 48, ShippingLane.ADJACENT_REGION);
        assertLane(92, 1, ShippingLane.INTER_REGION);
        assertLane(48, 1, ShippingLane.ADJACENT_REGION);
    }

    private void assertLane(int origin, int destination, ShippingLane expected) {
        assertThat(ShippingLane.of(origin, destination)).isEqualTo(expected);
        assertThat(ShippingLane.of(destination, origin)).isEqualTo(expected);
    }
}
