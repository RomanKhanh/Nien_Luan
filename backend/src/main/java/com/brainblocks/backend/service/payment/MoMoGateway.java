package com.brainblocks.backend.service.payment;

import com.brainblocks.backend.entity.Order;
import com.brainblocks.backend.exception.PaymentGatewayException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
public class MoMoGateway implements PaymentGateway {

    private static final Set<String> QUERY_ERROR_CODES = Set.of("10", "11", "12", "13", "45", "47");

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${momo.partner-code}")
    private String partnerCode;
    @Value("${momo.access-key}")
    private String accessKey;
    @Value("${momo.secret-key}")
    private String secretKey;
    @Value("${momo.endpoint}")
    private String endpoint;
    @Value("${momo.redirect-url}")
    private String redirectUrl;
    @Value("${momo.ipn-url}")
    private String ipnUrl;

    // số tiền gửi MoMo (VND, số nguyên) = tổng thanh toán của đơn, đã gồm phí vận chuyển
    static String amountOf(Order order) {
        return order.getTotalAmount().setScale(0, RoundingMode.HALF_UP).toBigInteger().toString();
    }

    @Override
    public String createPaymentUrl(Order order, String txnRef, String clientIp) {
        Map<String, Object> body = buildCreateRequest(order, txnRef);
        try {
            HttpResponse<String> response = postJson(HttpRequest.newBuilder(URI.create(endpoint)), body);
            Map<?, ?> result = objectMapper.readValue(response.body(), Map.class);
            if (!"0".equals(String.valueOf(result.get("resultCode")))) {
                throw new PaymentGatewayException("MoMo rejected the payment request: " + result.get("message"));
            }
            return (String) result.get("payUrl");
        } catch (PaymentGatewayException e) {
            throw e;
        } catch (Exception e) {
            throw new PaymentGatewayException("Cannot reach MoMo payment gateway", e);
        }
    }

    public Map<String, String> queryTransaction(String txnRef) {
        try {
            URI uri = URI.create(endpoint).resolve("/v2/gateway/api/query");
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new PaymentGatewayException("MoMo query endpoint must use HTTPS");
            }
            Map<String, Object> body = buildQueryRequest(txnRef, UUID.randomUUID().toString());
            HttpResponse<String> response = postJson(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(30)), body);
            if (response.statusCode() / 100 != 2) {
                throw new PaymentGatewayException("MoMo query returned HTTP " + response.statusCode());
            }

            // phản hồi query qua HTTPS không có chữ ký, đối chiếu mã đơn trước khi ghi nhận
            JsonNode result = objectMapper.readTree(response.body());
            if (result == null || !result.isObject()) {
                throw new PaymentGatewayException("Invalid MoMo query response");
            }
            String resultCode = result.path("resultCode").asText();
            if (QUERY_ERROR_CODES.contains(resultCode)) {
                throw new PaymentGatewayException("MoMo rejected the query: " + resultCode);
            }
            String transactionId = result.path("transId").asText("");
            if (!txnRef.equals(result.path("orderId").asText()) || !resultCode.matches("[0-9]+")
                    || ("0".equals(resultCode) && transactionId.isBlank())) {
                throw new PaymentGatewayException("Invalid MoMo query response");
            }
            return Map.of("orderId", txnRef, "resultCode", resultCode,
                    "amount", result.path("amount").asText(""), "transId", transactionId);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PaymentGatewayException("MoMo query interrupted", e);
        } catch (IOException | IllegalArgumentException e) {
            throw new PaymentGatewayException("Cannot query MoMo transaction", e);
        }
    }

    Map<String, Object> buildQueryRequest(String txnRef, String requestId) {
        String rawSignature = "accessKey=" + accessKey +
                "&orderId=" + txnRef +
                "&partnerCode=" + partnerCode +
                "&requestId=" + requestId;
        return Map.of("partnerCode", partnerCode, "requestId", requestId, "orderId", txnRef, "lang", "vi",
                "signature", hmacSHA256(secretKey, rawSignature));
    }

    private HttpResponse<String> postJson(HttpRequest.Builder request, Map<String, Object> body)
            throws IOException, InterruptedException {
        HttpRequest httpRequest = request.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body), StandardCharsets.UTF_8))
                .build();
        return httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
    }

    // body gửi lên API tạo giao dịch của MoMo, đã ký
    Map<String, Object> buildCreateRequest(Order order, String txnRef) {
        String amount = amountOf(order);
        String orderInfo = "Thanh toan don hang " + order.getOrderCode();
        String extraData = "";
        String requestType = "payWithMethod";

        String rawSignature = "accessKey=" + accessKey +
                "&amount=" + amount +
                "&extraData=" + extraData +
                "&ipnUrl=" + ipnUrl +
                "&orderId=" + txnRef +
                "&orderInfo=" + orderInfo +
                "&partnerCode=" + partnerCode +
                "&redirectUrl=" + redirectUrl +
                "&requestId=" + txnRef +
                "&requestType=" + requestType;
        String signature = hmacSHA256(secretKey, rawSignature);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerCode", partnerCode);
        body.put("partnerName", "BrainBlocks");
        body.put("storeId", "BrainBlocksStore");
        body.put("requestId", txnRef);
        body.put("amount", amount);
        body.put("orderId", txnRef);
        body.put("orderInfo", orderInfo);
        body.put("redirectUrl", redirectUrl);
        body.put("ipnUrl", ipnUrl);
        body.put("lang", "vi");
        body.put("extraData", extraData);
        body.put("requestType", requestType);
        body.put("signature", signature);
        return body;
    }

    @Override
    public boolean verifySignature(Map<String, String> params) {
        String receivedSignature = params.get("signature");
        if (receivedSignature == null) return false;

        String rawSignature = "accessKey=" + accessKey +
                "&amount=" + params.getOrDefault("amount", "") +
                "&extraData=" + params.getOrDefault("extraData", "") +
                "&message=" + params.getOrDefault("message", "") +
                "&orderId=" + params.getOrDefault("orderId", "") +
                "&orderInfo=" + params.getOrDefault("orderInfo", "") +
                "&orderType=" + params.getOrDefault("orderType", "") +
                "&partnerCode=" + params.getOrDefault("partnerCode", "") +
                "&payType=" + params.getOrDefault("payType", "") +
                "&requestId=" + params.getOrDefault("requestId", "") +
                "&responseTime=" + params.getOrDefault("responseTime", "") +
                "&resultCode=" + params.getOrDefault("resultCode", "") +
                "&transId=" + params.getOrDefault("transId", "");
        return receivedSignature.equalsIgnoreCase(hmacSHA256(secretKey, rawSignature));
    }

    @Override
    public boolean isSuccess(Map<String, String> params) {
        return "0".equals(params.get("resultCode"));
    }

    @Override
    public String extractTransactionId(Map<String, String> params) {
        return params.get("transId");
    }

    @Override
    public String extractTxnRef(Map<String, String> params) {
        return params.get("orderId");
    }

    @Override
    public String extractAmount(Map<String, String> params) {
        return params.get("amount");
    }

    private String hmacSHA256(String key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] result = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : result) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception e) {
            throw new IllegalStateException("Cannot sign MoMo data", e);
        }
    }
}
