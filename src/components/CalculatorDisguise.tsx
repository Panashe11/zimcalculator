
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface CalculatorProps {
  onUnlockVault: (pin: string) => boolean | Promise<boolean>;
}

// Safely evaluates mathematical expressions without eval() or Function().
function calculate(input: string): number {
  const source = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√/g, 'sqrt');

  const tokenPattern =
    /(?:sin|cos|tan|sqrt)|(?:\d+(?:\.\d*)?|\.\d+)|π|[()+\-*/%^]/gy;

  const tokens: string[] = [];
  let index = 0;

  while (index < source.length) {
    tokenPattern.lastIndex = index;
    const match = tokenPattern.exec(source);

    if (!match || match.index !== index) {
      throw new Error('Invalid expression');
    }

    tokens.push(match[0]);
    index = tokenPattern.lastIndex;
  }

  let position = 0;

  const peek = () => tokens[position];
  const consume = () => tokens[position++];

  function primary(): number {
    const token = consume();

    if (!token) throw new Error('Incomplete expression');

    if (token === '(') {
      const value = expression();

      if (consume() !== ')') throw new Error('Missing bracket');

      return value;
    }

    if (token === 'π') return Math.PI;

    if (['sin', 'cos', 'tan', 'sqrt'].includes(token)) {
      if (consume() !== '(') throw new Error('Missing bracket');

      const value = expression();

      if (consume() !== ')') throw new Error('Missing bracket');

      if (token === 'sin') return Math.sin(value);
      if (token === 'cos') return Math.cos(value);
      if (token === 'tan') return Math.tan(value);

      if (value < 0) throw new Error('Invalid square root');

      return Math.sqrt(value);
    }

    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
      throw new Error('Invalid number');
    }

    return Number(token);
  }

  function power(): number {
    const value = primary();

    if (peek() === '^') {
      consume();
      return Math.pow(value, unary());
    }

    return value;
  }

  function unary(): number {
    if (peek() === '+') {
      consume();
      return unary();
    }

    if (peek() === '-') {
      consume();
      return -unary();
    }

    let value = power();

    while (peek() === '%') {
      consume();
      value /= 100;
    }

    return value;
  }

  function term(): number {
    let value = unary();

    while (peek() === '*' || peek() === '/') {
      const operator = consume();
      const next = unary();

      if (operator === '*') {
        value *= next;
      } else {
        if (next === 0) throw new Error('Cannot divide by zero');
        value /= next;
      }
    }

    return value;
  }

  function expression(): number {
    let value = term();

    while (peek() === '+' || peek() === '-') {
      const operator = consume();
      const next = term();

      value = operator === '+' ? value + next : value - next;
    }

    return value;
  }

  const result = expression();

  if (position !== tokens.length || !Number.isFinite(result)) {
    throw new Error('Invalid calculation');
  }

  return result;
}

export default function CalculatorDisguise({
  onUnlockVault,
}: CalculatorProps) {
  const [display, setDisplay] = useState('0');
  const [expression, setExpression] = useState('');
  const [justCalculated, setJustCalculated] = useState(false);
  const [scientific, setScientific] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unlockArmed, setUnlockArmed] = useState(false);
  const [message, setMessage] = useState('');

  const headingTapCount = useRef(0);
  const headingTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const press = useCallback(
    async (key: string) => {
      if (busy) return;

      if (key === 'AC') {
        setDisplay('0');
        setExpression('');
        setJustCalculated(false);
        setMessage('');
        return;
      }

      if (key === 'DEL') {
        setDisplay((current) => {
          if (current === 'Error' || current.length <= 1) return '0';
          return current.slice(0, -1);
        });

        setJustCalculated(false);
        setMessage('');
        return;
      }

      if (key === '=') {
        // PIN authentication mode
        if (unlockArmed) {
          if (!/^\d{4,12}$/.test(display)) {
            setMessage('Enter a PIN containing 4–12 digits.');
            return;
          }

          setBusy(true);
          setMessage('Checking PIN...');

          try {
            const authenticated = await onUnlockVault(display);

            if (authenticated) {
              // The parent component opens SafeSpace.
              return;
            }

            setDisplay('0');
            setExpression('');
            setJustCalculated(false);
            setMessage('PIN not accepted. Please try again.');
          } catch {
            setMessage('Unable to unlock. Please try again.');
          } finally {
            setBusy(false);
          }

          return;
        }

        // Normal calculator mode
        try {
          const result = calculate(display);
          const formatted = String(Number(result.toPrecision(12)));

          setExpression(`${display} =`);
          setDisplay(formatted);
          setJustCalculated(true);
          setMessage('');
        } catch {
          setExpression('');
          setDisplay('Error');
          setJustCalculated(false);
        }

        return;
      }

      const isOperator = ['+', '−', '×', '÷', '^'].includes(key);

      setDisplay((current) => {
        if (current === 'Error') return key;

        if (justCalculated && !isOperator) {
          return key === '.' ? '0.' : key;
        }

        if (key === '.') {
          const currentNumber = current.split(/[+\-×÷^()%]/).pop() ?? '';

          if (currentNumber.includes('.')) return current;

          if (current === '0' || /[+\-×÷^(]$/.test(current)) {
            return current + '0.';
          }
        }

        if (current === '0' && !['.', ')', '%'].includes(key)) {
          return key;
        }

        return current + key;
      });

      setJustCalculated(false);
      setMessage('');
    },
    [busy, display, justCalculated, unlockArmed, onUnlockVault]
  );

  // Five quick taps activate the hidden PIN gateway.
  const handleHeadingTap = () => {
    headingTapCount.current += 1;

    if (headingTapTimer.current) {
      clearTimeout(headingTapTimer.current);
    }

    if (headingTapCount.current >= 5) {
      setUnlockArmed(true);
      setDisplay('0');
      setExpression('');
      setJustCalculated(false);
      setMessage('Enter your PIN and press =');

      headingTapCount.current = 0;
      return;
    }

    headingTapTimer.current = setTimeout(() => {
      headingTapCount.current = 0;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (headingTapTimer.current) {
        clearTimeout(headingTapTimer.current);
      }
    };
  }, []);

  // Keyboard support.
  useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const keyMap: Record<string, string> = {
        '*': '×',
        '/': '÷',
        '-': '−',
        Enter: '=',
        '=': '=',
        Backspace: 'DEL',
        Escape: 'AC',
      };

      const key = keyMap[event.key] ?? event.key;

      if (
        /^[0-9.]$/.test(key) ||
        ['+', '−', '×', '÷', '^', '=', 'DEL', 'AC', '(', ')', '%'].includes(key)
      ) {
        event.preventDefault();
        void press(key);
      }
    };

    window.addEventListener('keydown', handleKeyboard);

    return () => window.removeEventListener('keydown', handleKeyboard);
  }, [press]);

  const normalRows = [
    ['AC', 'DEL', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
  ];

  const scientificRows = [
    ['sin(', 'cos(', 'tan(', '√('],
    ['π', '(', ')', '^'],
  ];

  const handleButton = (key: string) => {
    if (key === '√(') {
      void press('sqrt(');
      return;
    }

    void press(key);
  };

  const renderButton = (key: string) => {
    const isOperator = ['÷', '×', '−', '+', '^'].includes(key);
    const isClear = key === 'AC' || key === 'DEL';
    const isScientific = scientificRows.flat().includes(key);

    return (
      <button
        key={key}
        type="button"
        disabled={busy}
        onClick={() => handleButton(key)}
        aria-label={key === 'DEL' ? 'Delete last character' : key}
        className={`
          h-[62px] sm:h-[68px] rounded-2xl
          flex items-center justify-center
          text-lg sm:text-xl font-medium
          transition-all duration-150 active:scale-95
          disabled:opacity-50
          ${
            isOperator
              ? 'bg-[#38251f] text-[#f4a17b] hover:bg-[#493027]'
              : isClear
                ? 'bg-[#292331] text-[#c9b9ed] hover:bg-[#383043]'
                : isScientific
                  ? 'bg-[#292331] text-[#c9b9ed] hover:bg-[#383043] text-sm'
                  : 'bg-[#201c26] text-white hover:bg-[#302b38]'
          }
          border border-white/[0.07]
        `}
      >
        {key === 'DEL' ? '⌫' : key}
      </button>
    );
  };

  return (
    <main className="min-h-screen w-full bg-[#100e14] text-white flex justify-center px-3 py-6 sm:py-10">
      <section className="w-full max-w-[440px]">

        {/* Calculator display */}
        <div className="mb-3 rounded-[22px] border border-[#393340] bg-[#201d25] min-h-[145px] px-6 py-5 flex flex-col justify-end shadow-lg">
          <div className="text-right text-sm text-[#a99bbd] min-h-6 overflow-x-auto whitespace-nowrap">
            {expression}
          </div>

          <div
            aria-live="polite"
            aria-atomic="true"
            className="text-right text-[48px] sm:text-[54px] font-light tracking-tight overflow-x-auto whitespace-nowrap"
          >
            {display}
          </div>
        </div>

        {/* Scientific toggle */}
        <div className="mb-3">
          <button
            type="button"
            onClick={() => setScientific((value) => !value)}
            aria-expanded={scientific}
            className="rounded-full bg-[#292331] border border-[#393340] px-4 py-2.5 text-sm text-[#d6c7f5] hover:bg-[#383043] transition"
          >
            <span className="mr-2">ƒx</span>
            {scientific ? 'Hide Scientific' : 'Scientific'}
          </button>
        </div>

        {/* Scientific functions */}
        {scientific && (
          <div className="grid grid-cols-4 gap-2.5 mb-3">
            {scientificRows.flat().map(renderButton)}
          </div>
        )}

        {/* Main keypad */}
        <div className="grid grid-cols-4 gap-2.5">
          {normalRows.flat().map(renderButton)}

          <button
            type="button"
            disabled={busy}
            onClick={() => void press('0')}
            className="col-span-2 h-[62px] sm:h-[68px] rounded-2xl bg-[#201c26] border border-white/[0.07] text-xl font-medium hover:bg-[#302b38] active:scale-95"
          >
            0
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void press('.')}
            className="h-[62px] sm:h-[68px] rounded-2xl bg-[#201c26] border border-white/[0.07] text-xl hover:bg-[#302b38] active:scale-95"
          >
            .
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void press('=')}
            className="h-[62px] sm:h-[68px] rounded-2xl bg-[#38251f] text-[#f4a17b] border border-white/[0.07] text-xl font-bold hover:bg-[#493027] active:scale-95"
          >
            =
          </button>
        </div>

        {/* Discreet calculator identity and PIN feedback */}
        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={handleHeadingTap}
            aria-label="Calculator"
            className="text-xs text-[#77717e] hover:text-[#aaa1b5] transition"
          >
            zimCalculator
          </button>

          {message && (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 text-sm text-[#c9b9ed]"
            >
              {message}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
