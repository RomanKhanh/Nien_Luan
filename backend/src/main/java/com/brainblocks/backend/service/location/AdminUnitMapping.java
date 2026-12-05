package com.brainblocks.backend.service.location;

import com.brainblocks.backend.dto.response.location.NewAddressLookupResponse;
import com.brainblocks.backend.dto.response.location.NewAddressLookupResponse.Candidate;
import com.brainblocks.backend.exception.ResourceNotFoundException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// Đọc đối chiếu một lần; thứ tự ứng viên trong file là thứ tự gợi ý.
@Component
public class AdminUnitMapping {
    private final LocationDirectory locations;
    private final Map<Integer, List<Candidate>> oldWards = new HashMap<>();
    private final Map<Integer, List<Candidate>> oldDistricts = new HashMap<>();
    private final Set<Integer> islandDistricts = new HashSet<>();

    public AdminUnitMapping(LocationDirectory locations) {
        this.locations = locations;
        try (InputStream in = new ClassPathResource("locations/vn-admin-mapping.json").getInputStream()) {
            JsonNode data = new JsonMapper().readTree(in);
            Map<Integer, String> provinces = new HashMap<>();
            data.path("provinces").forEach(p -> provinces.put(p.path("code").asInt(), p.path("name").asText()));
            Map<Integer, JsonNode> wards = new HashMap<>();
            data.path("wards").forEach(w -> wards.put(w.path("code").asInt(), w));
            load(data.path("oldWards"), oldWards, wards, provinces);
            load(data.path("oldDistricts"), oldDistricts, wards, provinces);
            data.path("islandOldDistricts").forEach(d -> islandDistricts.add(d.asInt()));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read administrative mapping", e);
        }
    }

    private static void load(JsonNode source, Map<Integer, List<Candidate>> target,
                             Map<Integer, JsonNode> wards, Map<Integer, String> provinces) {
        source.properties().forEach(entry -> {
            List<Candidate> candidates = new ArrayList<>();
            for (JsonNode ref : entry.getValue()) {
                JsonNode ward = wards.get(ref.path("w").asInt());
                int provinceCode = ward.path("provinceCode").asInt();
                candidates.add(new Candidate(provinceCode, provinces.get(provinceCode), ward.path("code").asInt(),
                        ward.path("name").asText(), ref.path("s").asText(), candidates.isEmpty()));
            }
            target.put(Integer.parseInt(entry.getKey()), List.copyOf(candidates));
        });
    }

    public NewAddressLookupResponse lookup(Integer districtCode, Integer wardCode) {
        LocationDirectory.District district = locations.district(districtCode)
                .orElseThrow(() -> new IllegalArgumentException("District code is invalid"));
        locations.resolve(district.provinceCode(), districtCode, wardCode);
        List<Candidate> candidates = wardCode == null ? oldDistricts.get(districtCode) : oldWards.get(wardCode);
        if (candidates == null || candidates.isEmpty()) {
            throw new ResourceNotFoundException("Administrative mapping not found");
        }
        return new NewAddressLookupResponse(candidates.size() > 1, candidates);
    }

    public boolean isIslandDistrict(Integer oldDistrictCode) {
        return oldDistrictCode != null && islandDistricts.contains(oldDistrictCode);
    }
}
