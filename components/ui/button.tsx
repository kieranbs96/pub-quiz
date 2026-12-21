import { Button as ButtonPrimitive } from '@base-ui/react/button'

// shadcn base-nova structure, using quiz theme tokens and wrapping labels.
export function Button({
  variant = 'default',
  ...props
}: ButtonPrimitive.Props & {
  variant?: 'default' | 'outline'
}) {
  return <ButtonPrimitive data-slot="button" data-variant={variant} {...props} />
}
