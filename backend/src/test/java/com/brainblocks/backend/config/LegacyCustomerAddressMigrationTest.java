package com.brainblocks.backend.config;

import com.brainblocks.backend.service.location.LocationDirectory;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.assertj.core.api.Assertions.assertThat;

class LegacyCustomerAddressMigrationTest {
    @ParameterizedTest
    @ValueSource(strings = {";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE", ""})
    void clearsOnlyMissingWardCodesAndCanRunAgain(String mode) {
        SingleConnectionDataSource source = new SingleConnectionDataSource(
                "jdbc:h2:mem:customer-address-" + System.nanoTime() + mode, "sa", "", true);
        try {
            JdbcTemplate jdbc = new JdbcTemplate(source);
            jdbc.execute("CREATE TABLE customers (id BIGINT PRIMARY KEY, default_province_code INT,"
                    + " default_district_code INT, default_ward_code INT)");
            jdbc.update("INSERT INTO customers VALUES (1, 79, 765, 26935), (2, 79, 765, 26929), (3, 77, 755, NULL)");
            LegacyCustomerAddressMigration migration = new LegacyCustomerAddressMigration(jdbc, new LocationDirectory());
            migration.run();
            migration.run();
            assertThat(jdbc.queryForObject("SELECT default_ward_code FROM customers WHERE id = 1", Integer.class)).isNull();
            assertThat(jdbc.queryForObject("SELECT default_province_code FROM customers WHERE id = 1", Integer.class))
                    .isEqualTo(79);
            assertThat(jdbc.queryForObject("SELECT default_district_code FROM customers WHERE id = 1", Integer.class))
                    .isEqualTo(765);
            assertThat(jdbc.queryForObject("SELECT default_ward_code FROM customers WHERE id = 2", Integer.class))
                    .isEqualTo(26929);
            assertThat(jdbc.queryForObject("SELECT default_ward_code FROM customers WHERE id = 3", Integer.class)).isNull();
        } finally {
            source.destroy();
        }
    }
}
