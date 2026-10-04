import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/feedback'
import { Table, Td, Th } from '@/components/ui/page'
import { formatMoney } from '@/lib/utils'
import { QuotationFrame } from './QuotationFrame'
import { deleteSavedQuote, loadSavedQuotes, rememberLatest } from './session'

function percentText(ratio: number) {
  return `${Math.round(ratio * 10000) / 100}%`
}

export function QuotationSavedPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const userId = session?.user.id
  const [rows, setRows] = useState(() => loadSavedQuotes(userId))

  function explain(id: string) {
    const quote = rows.find((row) => row.id === id)
    if (!quote) return
    rememberLatest(userId, quote)
    navigate('/billing/quote/assistant')
  }

  function remove(id: string) {
    if (!userId) return
    deleteSavedQuote(userId, id)
    setRows(loadSavedQuotes(userId))
  }

  return (
    <QuotationFrame
      title="Saved calculations"
      meta="Records of calculator runs. Changing a price means calculating again."
    >
      {rows.length === 0 ? (
        <EmptyState title="No saved calculations" hint="Run the Calculator, then save the result." />
      ) : (
        <Card>
          <CardBody className="p-0">
            <Table>
              <thead>
                <tr>
                  <Th>Quotation</Th>
                  <Th className="text-right">Adjusted cost</Th>
                  <Th className="text-right">Final price</Th>
                  <Th className="text-right">Gross margin</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <Td>
                      <p className="font-semibold">{row.title || 'Untitled'}</p>
                      <p className="text-body-md text-text-muted">{new Date(row.savedAt).toLocaleString()}</p>
                    </Td>
                    <Td className="text-right tabular-nums">{formatMoney(row.adjustedCost, row.currency)}</Td>
                    <Td className="text-right font-semibold tabular-nums">{formatMoney(row.finalPrice, row.currency)}</Td>
                    <Td className="text-right tabular-nums">{percentText(row.finalMargin)}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button type="button" size="sm" onClick={() => explain(row.id)}>Explain</Button>
                        <Button type="button" size="sm" onClick={() => remove(row.id)}>Delete</Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardBody>
        </Card>
      )}
    </QuotationFrame>
  )
}
