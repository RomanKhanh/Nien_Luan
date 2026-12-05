package com.brainblocks.backend.config;

import com.brainblocks.backend.enums.OrderStatus;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderStatusMigrationTest {
    @ParameterizedTest
    @ValueSource(strings = {";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE", ""})
    void leavesSchemaWithoutNamedConstraintUntouched(String mode) {
        var ds = new SingleConnectionDataSource("jdbc:h2:mem:order-no-check-" + System.nanoTime() + mode,
                "sa", "", true);
        try {
            var jdbc = new JdbcTemplate(ds);
            jdbc.execute("CREATE TABLE orders (status VARCHAR(40))");
            new OrderStatusMigration(jdbc).run();
            jdbc.update("INSERT INTO orders VALUES ('DELIVERY_FAILED')");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM orders", Integer.class)).isEqualTo(1);
        } finally {
            ds.destroy();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE", ""})
    void extendsLegacyCheckAndPreservesRows(String mode) {
        var ds = new SingleConnectionDataSource("jdbc:h2:mem:order-status-migration-" + System.nanoTime() + mode,
                "sa", "", true);
        try {
            var jdbc = new JdbcTemplate(ds);
            jdbc.execute("CREATE TABLE orders (status VARCHAR(40) NOT NULL, "
                    + "CONSTRAINT orders_status_check CHECK (status IN ('SHIPPING')))");
            jdbc.update("INSERT INTO orders VALUES ('SHIPPING')");
            assertThatThrownBy(() -> jdbc.update("INSERT INTO orders VALUES ('DELIVERY_FAILED')"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            var migration = new OrderStatusMigration(jdbc);
            migration.run();
            migration.run();
            for (var type : OrderStatus.values()) {
                jdbc.update("INSERT INTO orders VALUES (?)", type.name());
            }
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM orders", Integer.class))
                    .isEqualTo(OrderStatus.values().length + 1);
            assertThatThrownBy(() -> jdbc.update("INSERT INTO orders VALUES ('INVALID')"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            ds.destroy();
        }
    }
}
