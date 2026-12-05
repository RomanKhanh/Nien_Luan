package com.brainblocks.backend.config;

import com.brainblocks.backend.enums.OrderStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.stream.Collectors;

/** Cập nhật CHECK cũ vì Hibernate không tự mở rộng giá trị enum. */
@Component
@RequiredArgsConstructor
public class OrderStatusMigration implements CommandLineRunner {
    private final JdbcTemplate jdbc;

    @Override
    @Transactional
    public void run(String... args) {
        var checks = jdbc.queryForList("""
                SELECT cc.check_clause
                FROM information_schema.check_constraints cc
                JOIN information_schema.table_constraints tc
                  ON tc.constraint_schema = cc.constraint_schema
                 AND tc.constraint_name = cc.constraint_name
                WHERE LOWER(tc.table_name) = 'orders'
                  AND LOWER(tc.constraint_name) = 'orders_status_check'
                  AND tc.table_schema = CURRENT_SCHEMA
                """, String.class);
        if (checks.isEmpty() || checks.stream().allMatch(clause ->
                Arrays.stream(OrderStatus.values()).allMatch(type -> clause.contains("'" + type.name() + "'")))) {
            return;
        }
        String allowed = Arrays.stream(OrderStatus.values())
                .map(type -> "'" + type.name() + "'")
                .collect(Collectors.joining(", "));
        jdbc.execute("ALTER TABLE orders DROP CONSTRAINT orders_status_check");
        jdbc.execute("ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ("
                + allowed + "))");
    }
}
