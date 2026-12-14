import { AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY } from '../../../../src/shared/agent-launch/contracts/agent-launch-runtime-capability'
import { STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY } from '../../../../src/shared/agent-session/capabilities/agent-session-runtime-capabilities'
import { isTuiAgent } from '../../../../src/shared/agent-launch/catalog/tui-agent-config'
import { readHostStatusReply } from '../../query/host-status-query'
import { readProbedHostCapabilities } from '../../transport/connection/host-status-probe-operations'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { readMobileRegisteredAgents } from '../native-chat/agent-session/use-mobile-registered-agent'
import { preflightInstalledAgentsRead } from './mobile-agent-detection-operations'
import { readAgentLaunchSupport } from './agent-launch-request'

/** Local execution only. A registered provider may have neither program installed. */
export async function readChatOnlyAgents(
  client: RpcClient,
  target: Parameters<typeof preflightInstalledAgentsRead.request>[1],
  terminal: readonly unknown[],
  automationCapabilities?: readonly string[]
): Promise<Set<string>> {
  try {
    const caps =
      automationCapabilities ?? readProbedHostCapabilities(await readHostStatusReply(client))
    if (!caps?.includes(STRUCTURED_AGENT_SESSION_RUNTIME_CAPABILITY)) {
      return new Set()
    }
    if (!automationCapabilities) {
      const support = readAgentLaunchSupport(caps)
      if (!support || !support.replay || !caps.includes(AGENT_LAUNCH_SURFACE_RUNTIME_CAPABILITY)) {
        return new Set()
      }
    }
    const [installed, registered] = await Promise.all([
      preflightInstalledAgentsRead.request(client, target),
      readMobileRegisteredAgents(client)
    ])
    const chats = new Set(registered?.map((row) => row.agent))
    const candidates = preflightInstalledAgentsRead.interpret(installed).filter(isTuiAgent)
    return new Set(candidates.filter((id) => !terminal.includes(id) && chats.has(id)))
  } catch {
    // Older hosts can still offer the original terminal list.
    return new Set()
  }
}
