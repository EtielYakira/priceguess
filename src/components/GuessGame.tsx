import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import confetti from "canvas-confetti";

type GuessResult = {
  guessValue: number;
  deltaPct: number;
  direction: "up" | "down";
  proximity: "near" | "far";
  isCorrect: boolean;
};

type GuessGameProps = {
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
  challengeDate: string;
  isLoggedIn: boolean;
};

const MAX_ATTEMPTS = 6;

export default function GuessGame({
  itemName,
  description,
  imageUrl,
  unit,
  targetPrice,
  challengeDate,
  isLoggedIn,
}: GuessGameProps) {
  const [guessInput, setGuessInput] = useState("");
  const [attempts, setAttempts] = useState<GuessResult[]>([]);
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");
  const [error, setError] = useState<string | null>(null);

  const remainingAttempts = MAX_ATTEMPTS - attempts.length;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (status !== "playing") {
      return;
    }

    const guessValue = Number(guessInput);
    if (!Number.isFinite(guessValue) || guessValue <= 0) {
      setError("Please enter a valid positive number.");
      return;
    }

    const normalizedGuess = roundToCents(guessValue);
    const normalizedTarget = roundToCents(targetPrice);
    const delta = normalizedGuess - normalizedTarget;
    const deltaPct = (delta / normalizedTarget) * 100;
    const isCorrect = Math.abs(delta) < 0.005;
    const proximity = Math.abs(deltaPct) <= 15 ? "near" : "far";
    const direction = delta < 0 ? "up" : "down";

    const result: GuessResult = {
      guessValue: normalizedGuess,
      deltaPct,
      direction,
      proximity,
      isCorrect,
    };

    const nextAttempts = [...attempts, result];
    setAttempts(nextAttempts);
    setGuessInput("");

    if (isCorrect) {
      setStatus("won");
      triggerConfetti();
    } else if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus("lost");
    }

    if (isLoggedIn) {
      await persistGuess({
        challengeDate,
        guessValue: normalizedGuess,
        attemptIndex: nextAttempts.length,
        isCorrect,
        deltaPct,
      });
    }
  };

  const statusMessage = useMemo(() => {
    if (status === "won") {
      return "Great job! You guessed the exact price.";
    }
    if (status === "lost") {
      return `Out of attempts. The correct price was ₪${targetPrice.toFixed(2)}.`;
    }
    return null;
  }, [status, targetPrice]);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="rounded-3xl bg-white/80 p-6 shadow-lg backdrop-blur">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          <div className="flex h-32 w-32 items-center justify-center rounded-2xl bg-slate-100">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={itemName}
                className="h-full w-full rounded-2xl object-cover"
                loading="lazy"
              />
            ) : (
              <span className="text-sm text-slate-500">No image</span>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <h1 className="text-2xl font-semibold text-slate-900">{itemName}</h1>
            {description && (
              <p className="text-sm text-slate-600">{description}</p>
            )}
            {unit && (
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Unit: {unit}
              </p>
            )}
          </div>
        </div>
      </header>

      <div className="rounded-3xl bg-white/80 p-6 shadow-lg backdrop-blur">
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>Attempts left</span>
          <span className="text-base font-semibold text-slate-900">
            {remainingAttempts} / {MAX_ATTEMPTS}
          </span>
        </div>

        <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
          <label className="text-sm font-medium text-slate-700">
            Your price guess (₪)
          </label>
          <div className="space-y-3">
            {Array.from({ length: MAX_ATTEMPTS }, (_, index) => {
              const attempt = attempts[index];

              if (attempt) {
                return (
                  <LockedGuessRow
                    key={`locked-${attempt.guessValue}-${index}`}
                    attempt={attempt}
                  />
                );
              }

              if (index === attempts.length && status === "playing") {
                return (
                  <ActiveGuessRow
                    key="active"
                    value={guessInput}
                    onChange={(value) => setGuessInput(value)}
                    disabled={status !== "playing"}
                  />
                );
              }

              return <EmptyGuessRow key={`empty-${index}`} />;
            })}
          </div>
          {error && <p className="text-sm text-rose-500">{error}</p>}
          <button
            type="submit"
            className="rounded-2xl bg-indigo-600 px-4 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
            disabled={status !== "playing"}
          >
            Submit guess
          </button>
        </form>

        {statusMessage && (
          <p className="mt-4 rounded-2xl bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
            {statusMessage}
          </p>
        )}
        {status === "lost" && (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-slate-50 px-4 py-5 text-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-white shadow-sm">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={itemName}
                  className="h-full w-full rounded-2xl object-cover"
                  loading="lazy"
                />
              ) : (
                <span className="text-xs text-slate-400">No image</span>
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">{itemName}</p>
              {description && (
                <p className="text-xs text-slate-600">{description}</p>
              )}
              <p className="text-xs text-slate-500">
                Answer: ₪{targetPrice.toFixed(2)}
                {unit ? ` / ${unit}` : ""}
              </p>
            </div>
          </div>
        )}
      </div>

      {!isLoggedIn && (
        <div className="rounded-3xl border border-dashed border-indigo-200 bg-indigo-50/70 p-5 text-sm text-indigo-700">
          Log in to keep your daily history and unlock the archive.
        </div>
      )}
    </section>
  );
}

function LockedGuessRow({ attempt }: { attempt: GuessResult }) {
  const arrowClass =
    attempt.proximity === "near"
      ? "text-amber-500"
      : "text-slate-400";

  return (
    <div className="flex items-center gap-3">
      <input
        type="text"
        readOnly
        value={`₪${attempt.guessValue.toFixed(2)}`}
        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-lg font-semibold text-slate-900 shadow-sm"
      />
      <span
        className={`${arrowClass} flex w-6 items-center justify-center text-xl`}
      >
        {attempt.direction === "up" ? "↑" : "↓"}
      </span>
    </div>
  );
}

function ActiveGuessRow({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-lg shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50"
        placeholder="e.g. 14.90"
        disabled={disabled}
      />
      <span className="flex w-6 items-center justify-center text-xl text-slate-300">
        →
      </span>
    </div>
  );
}

function EmptyGuessRow() {
  return (
    <div className="flex items-center gap-3">
      <input
        type="text"
        readOnly
        value=""
        placeholder="—"
        className="w-full rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-lg text-slate-300 shadow-sm"
      />
      <span className="flex w-6 items-center justify-center text-xl text-slate-200">
        →
      </span>
    </div>
  );
}

async function persistGuess(payload: {
  challengeDate: string;
  guessValue: number;
  attemptIndex: number;
  isCorrect: boolean;
  deltaPct: number;
}) {
  try {
    await fetch("/api/guess", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore persistence errors for gameplay flow.
  }
}

function triggerConfetti() {
  confetti({
    particleCount: 120,
    spread: 70,
    origin: { y: 0.7 },
  });
}

function roundToCents(value: number) {
  return Math.round(value * 100) / 100;
}
