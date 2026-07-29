"use client";

import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { useState, useTransition } from "react";

import {
  completeFakePaymentAction,
  initiatePaymentAction,
} from "@/features/connection/actions";
import type { FakePaymentScenario } from "@/features/connection/providers";
import type { PaymentInitiation } from "@/features/connection/repository";

const fakeScenarios: Array<{
  value: FakePaymentScenario;
  label: string;
}> = [
  { value: "success", label: "개발 결제 성공" },
  { value: "failure", label: "개발 결제 실패" },
  { value: "cancellation", label: "개발 결제 취소" },
  { value: "delayed_success", label: "지연 승인 대기" },
  { value: "duplicate_webhook", label: "중복 이벤트 성공" },
];

function safeMessage(code: string): string {
  const messages: Record<string, string> = {
    PAYMENT_ALREADY_PROCESSING:
      "이미 시작한 결제가 있습니다. 잠시 뒤 결과를 확인해주세요.",
    PAYMENT_RATE_LIMITED:
      "결제 요청이 너무 많습니다. 잠시 뒤 다시 시도해주세요.",
    PAYMENT_NOT_AVAILABLE: "현재는 결제를 시작할 수 없습니다.",
    PAYMENT_ALREADY_COMPLETED: "회원님의 결제가 이미 처리되었습니다.",
  };
  return messages[code] ?? "결제 준비 중 문제가 발생했습니다. 다시 시도해주세요.";
}

export function PaymentLauncher({
  proposalId,
  fakeProvider,
}: {
  proposalId: string;
  fakeProvider: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [payment, setPayment] = useState<PaymentInitiation | null>(null);
  const [message, setMessage] = useState("");

  function initiate() {
    setMessage("");
    startTransition(async () => {
      const result = await initiatePaymentAction(proposalId);
      if (!result.ok) {
        setMessage(safeMessage(result.error));
        return;
      }
      setPayment(result.payment);
      if (result.payment.provider !== "toss") return;
      if (!result.payment.tossClientKey) {
        setMessage("결제 제공자 설정을 확인해주세요.");
        return;
      }
      try {
        const tossPayments = await loadTossPayments(
          result.payment.tossClientKey,
        );
        const paymentWindow = tossPayments.payment({
          customerKey: result.payment.customerKey,
        });
        await paymentWindow.requestPayment({
          method: "CARD",
          amount: {
            currency: "KRW",
            value: result.payment.amount,
          },
          orderId: result.payment.orderId,
          orderName: result.payment.orderName,
          successUrl: result.payment.successUrl,
          failUrl: result.payment.failUrl,
        });
      } catch {
        setMessage(
          "결제창을 열지 못했습니다. 진행 중인 결제가 없다면 잠시 뒤 다시 시도해주세요.",
        );
      }
    });
  }

  function completeFake(scenario: FakePaymentScenario) {
    if (!payment) return;
    setMessage("");
    startTransition(async () => {
      const result = await completeFakePaymentAction({
        proposalId,
        attemptId: payment.attemptId,
        scenario,
      });
      if (result.ok) {
        window.location.assign(`/introductions/${proposalId}/connection`);
        return;
      }
      if (result.outcome === "cancelled") {
        setMessage("개발용 결제 취소가 반영되었습니다.");
      } else if (result.outcome === "delayed") {
        setMessage(
          "개발용 지연 승인이 대기 중입니다. 같은 버튼을 다시 누르면 제공자 승인 도착을 재현합니다.",
        );
        return;
      } else {
        setMessage(
          "개발용 결제 실패가 반영되었습니다. 정책상 다시 결제할 수 있습니다.",
        );
      }
      setPayment(null);
    });
  }

  return (
    <section className="decision-panel" aria-labelledby="payment-action-title">
      <h2 id="payment-action-title">회원님의 결제</h2>
      <p className="privacy-note">
        브라우저의 성공 이동만으로 결제를 완료 처리하지 않습니다. 서버가
        제공자에게 승인 결과를 확인한 뒤 상태를 변경합니다.
      </p>
      {!payment ? (
        <button
          className="button button-primary"
          disabled={isPending}
          onClick={initiate}
          type="button"
        >
          {isPending ? "결제 준비 중…" : "결제하기"}
        </button>
      ) : null}
      {payment && fakeProvider ? (
        <div className="fake-payment-controls">
          <strong>개발 전용 결제 시나리오</strong>
          <p>
            개발용 가상 결제입니다. 실제 금액은 청구되지 않습니다. 이
            조작부는 운영 환경에서 초기화되지 않습니다.
          </p>
          <div className="decision-actions">
            {fakeScenarios.map((scenario) => (
              <button
                className="button button-secondary"
                disabled={isPending}
                key={scenario.value}
                onClick={() => completeFake(scenario.value)}
                type="button"
              >
                {scenario.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {message ? <p className="form-message">{message}</p> : null}
    </section>
  );
}
