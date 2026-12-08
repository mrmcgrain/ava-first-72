import { journeyTool } from '../routing/contracts.mjs';
import { buildInstructions, GREETING } from './prompt.mjs';
import { PublicError } from './realtime.mjs';
import { searchTool } from './tools.mjs';

export function createTextProvider({ apiKey, backendModel, scenarioTime, fictional, transitEnabled, fetchImpl = fetch }) {
  const tools = [searchTool, ...(!fictional && transitEnabled ? [journeyTool] : [])].map((tool) => ({ ...tool, strict: false }));
  const policy = buildInstructions(scenarioTime, { fictional, transitEnabled })
    .replace(/^You are Ava[^\n]*\n/, '')
    .replace(`Begin with exactly: "${GREETING}"\n`, '')
    .replaceAll('Audio and tool context', 'Chat messages and tool context')
    .replace('each spoken response', 'each written reply');
  const instructions = `You are Ava chatting with the caller in writing. The chat already displays your greeting. Answer the latest caller message directly. Write plain text and follow the resource and guest policies below.\n${policy}`;
  const failed = () => new PublicError(502, 'text_reply_failed', 'Ava could not finish this reply. Try again.');

  return {
    async reply({ input, safetyId, signal, execute }) {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(35_000)]);
      let result;
      // Each request either completes the reply or makes one Luna call.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        let data;
        try {
          const response = await fetchImpl('https://api.openai.com/v1/responses', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            signal: deadline,
            body: JSON.stringify({
              model: backendModel, store: false, safety_identifier: safetyId, instructions, input,
              tools, tool_choice: attempt < 4 ? 'auto' : 'none', parallel_tool_calls: false,
              max_output_tokens: 3000, reasoning: { effort: 'low' },
            }),
          });
          if (!response.ok) {
            await response.body?.cancel();
            throw failed();
          }
          data = await response.json();
        } catch { throw failed(); }
        if (data.status !== 'completed' || !Array.isArray(data.output)) throw failed();
        input.push(...data.output);
        const calls = data.output.filter((item) => item.type === 'function_call');
        if (!calls.length) {
          const reply = data.output.filter((item) => item.type === 'message' && item.role === 'assistant')
            .flatMap((item) => item.content).map((part) => part.text || part.refusal).filter(Boolean).join('\n').trim();
          if (!reply) throw failed();
          return { reply, result, history: input };
        }
        if (calls.length !== 1 || attempt === 4) throw failed();
        deadline.throwIfAborted();
        const { name, call_id, arguments: args } = calls[0];
        let toolResult;
        try {
          toolResult = await execute({ name, call_id, arguments: args });
          result = toolResult.output;
        } catch (error) {
          if (!(error instanceof PublicError) || !['invalid_tool_call', 'invalid_tool_arguments', 'tool_limit'].includes(error.code)) throw error;
          toolResult = { error: error.message };
        }
        input.push({ type: 'function_call_output', call_id, output: JSON.stringify(toolResult) });
      }
      throw failed();
    },
  };
}
