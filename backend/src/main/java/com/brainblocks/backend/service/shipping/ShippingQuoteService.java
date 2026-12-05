package com.brainblocks.backend.service.shipping;

import com.brainblocks.backend.dto.response.shipping.ShippingQuoteResponse;
import com.brainblocks.backend.dto.response.shipping.ShippingQuoteResponse.ParcelContentResponse;
import com.brainblocks.backend.dto.response.shipping.ShippingQuoteResponse.ParcelResponse;
import com.brainblocks.backend.entity.Cart;
import com.brainblocks.backend.entity.CartItem;
import com.brainblocks.backend.enums.ShippingLane;
import com.brainblocks.backend.repository.CartRepository;
import com.brainblocks.backend.security.CurrentUserProvider;
import com.brainblocks.backend.service.location.AdminUnitMapping;
import com.brainblocks.backend.service.location.LocationDirectory;
import com.brainblocks.backend.service.location.LocationDirectory.Province;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Báo giá phí vận chuyển cho giỏ hàng hiện tại của khách. Chỉ báo giá, chưa cộng vào đơn hàng.
 */
@Service
@RequiredArgsConstructor
public class ShippingQuoteService {
    private final LocationDirectory locations;
    private final AdminUnitMapping mapping;
    private final ShippingProperties props;
    private final ShippingCalculator calculator;
    private final CartRepository cartRepository;
    private final CurrentUserProvider currentUserProvider;

    @Transactional(readOnly = true)
    public ShippingQuoteResponse quoteCurrentCart(Integer provinceCode, Integer districtCode, Integer wardCode) {
        Province province = locations.province(provinceCode)
                .orElseThrow(() -> new IllegalArgumentException("Province code is invalid"));
        // giỏ rỗng (hoặc chưa có giỏ) thì phí 0đ
        List<CartItem> cartItems = cartRepository.findWithItemsByCustomerId(currentUserProvider.getCurrentUserId())
                .map(Cart::getItems)
                .orElse(List.of());
        return toResponse(province, quote(province, districtCode, wardCode, cartItems));
    }

    /**
     * Phí vận chuyển các dòng giỏ hàng tới một tỉnh. Dùng chung cho API báo giá và lúc tạo đơn
     * (OrderService tự tính lại, không nhận phí từ client) nên hai nơi luôn ra cùng một số.
     */
    public ShippingQuote quote(Province province, Integer districtCode, Integer wardCode, List<CartItem> cartItems) {
        if (districtCode == null) {
            if (wardCode != null) {
                throw new IllegalArgumentException("District is required when ward is provided");
            }
        } else {
            LocationDirectory.District district = locations.district(districtCode)
                    .orElseThrow(() -> new IllegalArgumentException("District code is invalid"));
            if (district.provinceCode() != province.code()) {
                throw new IllegalArgumentException("District does not belong to the selected province");
            }
            if (wardCode != null || !district.hasWards()) {
                locations.resolve(province.code(), districtCode, wardCode);
            }
        }
        List<ShippingItem> items = cartItems.stream()
                .map(item -> ShippingItem.of(item.getProduct(), item.getQuantity()))
                .toList();
        return calculator.quote(province.region(), ShippingLane.of(props.originProvinceCode(), province.code()),
                mapping.isIslandDistrict(districtCode), items);
    }

    private static ShippingQuoteResponse toResponse(Province province, ShippingQuote quote) {
        List<ParcelResponse> parcels = quote.parcels().stream()
                .map(p -> new ParcelResponse(
                        p.contents().stream()
                                .map(c -> new ParcelContentResponse(c.productId(), c.name(), c.quantity()))
                                .toList(),
                        p.actualWeightGrams(), p.volumetricWeightGrams(), p.chargeableWeightGrams(), p.oversized(),
                        p.baseFee()))
                .toList();
        return new ShippingQuoteResponse(province.code(), province.name(), quote.zone().name(), quote.zone().label(),
                quote.lane().name(), quote.lane().label(), quote.islandSurcharge(), quote.islandSurcharge().signum() > 0,
                quote.actualWeightGrams(), quote.volumetricWeightGrams(), quote.chargeableWeightGrams(),
                quote.parcelCount(), parcels, quote.baseFee(), quote.bulkySurcharge(), quote.totalFee(),
                quote.warnings());
    }
}
