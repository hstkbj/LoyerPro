import React from 'react';
import { Input } from './Input';
import { formatThousands, parseThousands } from '../../lib/catalog';

type MoneyInputProps = Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  /** Valeur « brute » (chiffres seulement, ex. "1100000"). */
  value: string;
  onValueChange: (raw: string) => void;
};

/** Champ de montant : les chiffres se séparent par groupes de 3 en direct (1 100 000). */
export function MoneyInput({ value, onValueChange, ...props }: MoneyInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={formatThousands(value)}
      onChange={(e) => onValueChange(parseThousands(e.target.value).slice(0, 12))}
    />
  );
}
