package com.brainblocks.backend.dto.response.location;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record NewAddressLookupResponse(boolean split, List<Candidate> candidates) {
    public record Candidate(int provinceCode, String provinceName, int wardCode, String wardName,
                            String scope, @JsonProperty("isDefault") boolean isDefault) {
    }
}
