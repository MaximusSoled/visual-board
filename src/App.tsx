import { ReactFlowProvider } from '@xyflow/react'
import { BoardCanvas } from './components/BoardCanvas'

export function App() {
  return (
    <ReactFlowProvider>
      <BoardCanvas />
    </ReactFlowProvider>
  )
}

export default App
