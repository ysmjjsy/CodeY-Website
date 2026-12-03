/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { render, screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { expect, test } from 'vitest'

import { Form, FormControl, FormField, FormItem } from '@/components/ui/form'
import { Input } from '@/components/ui/input'

function Harness() {
  const form = useForm({ defaultValues: { name: '' } })
  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name='name'
        render={({ field }) => (
          <FormItem>
            <FormControl>
              <Input placeholder='System name' {...field} />
            </FormControl>
          </FormItem>
        )}
      />
    </Form>
  )
}

test('a form control keeps the child component data-slot so surface skins still reach it', () => {
  render(<Harness />)
  // The quiet-fill skin in console-design.css keys on data-slot='input'.
  // FormControl used to overwrite it with 'form-control', which left every
  // form field framed white-on-white instead of quiet-filled.
  expect(screen.getByPlaceholderText('System name')).toHaveAttribute(
    'data-slot',
    'input'
  )
})
