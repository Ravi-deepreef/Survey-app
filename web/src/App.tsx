import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from '@/components/ui/card'

// Placeholder home page. W1 (#17) replaces this with the app shell + routes.
export default function App() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md rounded-2xl">
        <CardHeader>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Survey Admin
          </h1>
          <CardDescription>
            AI-driven field survey POC. The web scaffold is ready.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="h-14 w-full rounded-[14px] text-base">
            Get started
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
