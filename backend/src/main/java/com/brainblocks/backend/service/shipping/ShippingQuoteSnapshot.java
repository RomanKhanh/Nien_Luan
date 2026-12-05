package com.brainblocks.backend.service.shipping;

import com.brainblocks.backend.enums.Region;
import com.brainblocks.backend.enums.ShippingLane;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

// Bản chụp chỉ lưu nội bộ trên đơn, không đưa ra API.
public record ShippingQuoteSnapshot(int schemaVersion, Instant quotedAt, String rateVersion,
                                    int originProvinceCode, Destination destination, ShippingLane lane,
                                    Region region, Parameters parameters, List<ShippingQuote.Parcel> parcels,
                                    BigDecimal baseFee, BigDecimal bulkySurcharge, BigDecimal islandSurcharge,
                                    BigDecimal totalFee, List<String> warnings) {
    public record Destination(int provinceCode, Integer districtCode, Integer wardCode) {
    }

    public record Parameters(int volumetricDivisor, int weightStepGrams, BigDecimal roundingStep,
                             int parcelMaxGrams) {
    }

    @Component
    public static class Writer {
        private final ShippingProperties properties;
        private final JsonMapper mapper;

        public Writer(ShippingProperties properties, JsonMapper mapper) {
            this.properties = properties;
            this.mapper = mapper;
        }

        public String serialize(int provinceCode, Integer districtCode, Integer wardCode, ShippingQuote quote) {
            Parameters parameters = new Parameters(properties.volumetricDivisor(), properties.weightStepGrams(),
                    properties.roundingStep(), properties.parcelMaxGrams());
            return mapper.writeValueAsString(new ShippingQuoteSnapshot(1, Instant.now(), properties.rateVersion(),
                    properties.originProvinceCode(), new Destination(provinceCode, districtCode, wardCode),
                    quote.lane(), quote.zone(), parameters, quote.parcels(), quote.baseFee(), quote.bulkySurcharge(),
                    quote.islandSurcharge(), quote.totalFee(), quote.warnings()));
        }
    }
}
