package com.brainblocks.backend.dto.response.location;

public record NewAddressResponse(int provinceCode, String provinceName, int wardCode, String wardName,
                                 String fullAddress) {
}
