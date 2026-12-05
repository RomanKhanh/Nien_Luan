package com.brainblocks.backend.service.shipping;

import com.brainblocks.backend.enums.Region;
import com.brainblocks.backend.enums.ShippingLane;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.math.BigDecimal;

// Bảng giá VND, khối lượng gram, kích thước cm.
@Validated
@ConfigurationProperties(prefix = "app.shipping")
public record ShippingProperties(
        @Positive int volumetricDivisor,
        @Positive int parcelMaxGrams,
        @Positive int weightStepGrams,
        @NotNull @Positive BigDecimal roundingStep,
        @Positive int originProvinceCode,
        @NotBlank String rateVersion,
        @NotNull @Valid LaneRates lanes,
        @NotNull @Valid IslandSurcharge island,
        @NotNull @Valid BulkySurcharge bulky
) {
    public record ZoneRate(@NotNull @PositiveOrZero BigDecimal firstStepFee,
                           @NotNull @PositiveOrZero BigDecimal additionalStepFee) {
    }

    public record LaneRates(@NotNull @Valid ZoneRate intraProvince,
                            @NotNull @Valid ZoneRate intraRegion,
                            @NotNull @Valid ZoneRate adjacentRegion,
                            @NotNull @Valid ZoneRate interRegion) {
        public ZoneRate of(ShippingLane lane) {
            return switch (lane) {
                case INTRA_PROVINCE -> intraProvince;
                case INTRA_REGION -> intraRegion;
                case ADJACENT_REGION -> adjacentRegion;
                case INTER_REGION -> interRegion;
            };
        }
    }

    public record IslandSurcharge(@NotNull @PositiveOrZero BigDecimal fee) {
    }

    public record BulkySurcharge(@NotNull @PositiveOrZero BigDecimal fee,
                                @Positive long volumeThresholdCm3, @Positive int edgeThresholdCm) {
    }

    @AssertTrue(message = "Origin province code is invalid")
    public boolean isOriginProvinceValid() {
        try {
            Region.ofProvince(originProvinceCode);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
