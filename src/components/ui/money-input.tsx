import type { InputHTMLAttributes } from 'react'
import { Input } from '@/components/ui/form'
import { moneyPlaceholder, sanitizeMoneyInput } from '@/lib/money'

type MoneyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'inputMode' | 'type'> & {
  value: string
  onChange: (value: string) => void
}

export function MoneyInput({ value, onChange, placeholder, ...props }: MoneyInputProps) {
  return (
    <Input
      {...props}
      inputMode="decimal"
      placeholder={placeholder ?? moneyPlaceholder()}
      value={value}
      onChange={(event) => onChange(sanitizeMoneyInput(event.target.value))}
    />
  )
}
