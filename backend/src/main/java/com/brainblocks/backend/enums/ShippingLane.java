package com.brainblocks.backend.enums;

public enum ShippingLane {
    INTRA_PROVINCE("Nội tỉnh"),
    INTRA_REGION("Nội miền"),
    ADJACENT_REGION("Cận miền"),
    INTER_REGION("Liên miền");

    private final String label;

    ShippingLane(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    public static ShippingLane of(int originProvinceCode, int destinationProvinceCode) {
        Region origin = Region.ofProvince(originProvinceCode);
        Region destination = Region.ofProvince(destinationProvinceCode);
        if (originProvinceCode == destinationProvinceCode) {
            return INTRA_PROVINCE;
        }
        if (origin == destination) {
            return INTRA_REGION;
        }
        return origin == Region.MIEN_TRUNG || destination == Region.MIEN_TRUNG
                ? ADJACENT_REGION : INTER_REGION;
    }
}
