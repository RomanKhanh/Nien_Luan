package com.brainblocks.backend.config;

import com.brainblocks.backend.service.location.LocationDirectory;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class LegacyCustomerAddressMigration implements CommandLineRunner {
    private final JdbcTemplate jdbcTemplate;
    private final LocationDirectory locations;

    @Override
    public void run(String... args) {
        // Chỉ xóa mã xã không còn tồn tại, giữ tỉnh/huyện để khách chọn lại.
        for (Integer code : jdbcTemplate.queryForList(
                "SELECT DISTINCT default_ward_code FROM customers WHERE default_ward_code IS NOT NULL", Integer.class)) {
            if (locations.ward(code).isEmpty()) {
                jdbcTemplate.update("UPDATE customers SET default_ward_code = NULL WHERE default_ward_code = ?", code);
            }
        }
    }
}
