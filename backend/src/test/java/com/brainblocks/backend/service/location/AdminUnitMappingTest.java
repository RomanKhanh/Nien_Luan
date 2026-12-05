package com.brainblocks.backend.service.location;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AdminUnitMappingTest {
    private final LocationDirectory locations = new LocationDirectory();
    private final AdminUnitMapping mapping = new AdminUnitMapping(locations);

    @Test
    void everyOldWardHasCandidatesAndExactlyOneDefault() {
        locations.provinces().forEach(p -> p.districts().forEach(d -> d.wards().forEach(w -> {
            var result = mapping.lookup(d.code(), w.code());
            assertThat(result.candidates()).isNotEmpty();
            assertThat(result.candidates().stream().filter(c -> c.isDefault()).count()).isEqualTo(1);
            assertThat(result.candidates().getFirst().isDefault()).isTrue();
            assertThat(result.split()).isEqualTo(result.candidates().size() > 1);
        })));
    }

    @Test
    void fiveDistrictsWithoutWardsMapToSpecialZones() {
        var districts = locations.provinces().stream().flatMap(p -> p.districts().stream())
                .filter(d -> !d.hasWards()).toList();
        assertThat(districts).hasSize(5);
        districts.forEach(d -> {
            var result = mapping.lookup(d.code(), null);
            assertThat(result.split()).isFalse();
            assertThat(result.candidates().getFirst().wardName()).startsWith("Đặc khu");
            assertThat(mapping.isIslandDistrict(d.code())).isTrue();
        });
    }

    @Test
    void splitWardKeepsDefaultOrderAndMergedProvince() {
        var result = mapping.lookup(918, 31178);
        assertThat(result.split()).isTrue();
        assertThat(result.candidates()).extracting(c -> c.wardCode()).containsExactly(31168, 31120);
        assertThat(result.candidates()).extracting(c -> c.wardName())
                .containsExactly("Phường Bình Thủy", "Phường Cái Khế");
        assertThat(result.candidates()).allSatisfy(c -> {
            assertThat(c.provinceCode()).isEqualTo(92);
            assertThat(c.provinceName()).isEqualTo("Thành phố Cần Thơ");
        });
        var socTrang = locations.province(94).orElseThrow().districts().getFirst();
        assertThat(mapping.lookup(socTrang.code(), socTrang.wards().getFirst().code()).candidates())
                .allSatisfy(c -> assertThat(c.provinceCode()).isEqualTo(92));
    }

    @Test
    void invalidRelationsAreRejected() {
        assertThatThrownBy(() -> mapping.lookup(916, 31178)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> mapping.lookup(918, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> mapping.lookup(99999, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> mapping.lookup(755, 31178)).isInstanceOf(IllegalArgumentException.class);
    }
}
