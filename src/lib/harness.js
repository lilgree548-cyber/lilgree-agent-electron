'use strict';
/**
 * Agent harness: model <-> tools loop.
 * provider.chat({messages, tools, temperature, onToken, signal})
 *   -> { content, toolCalls: [{id,name,args}], usage }
 * Neutral messages: {role:'system'|'user'|'assistant'|'tool', content, toolCalls?, toolCallId?, name?}
 */
async function runAgent({ provider, messages, tools = [], temperature, maxIterations = 8, onToken, onEvent, signal }) {
  const msgs = messages.slice();
  const byName = new Map(tools.map(t => [t.name, t]));
  let usage = null;
  for (let iter = 0; iter <= maxIterations; iter++) {
    if (signal && signal.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
    const res = await provider.chat({ messages: msgs, tools, temperature, onToken, signal,
      onStatus: onEvent ? (message) => onEvent({ type: 'status', message }) : undefined });
    if (res.usage) usage = res.usage;
    const calls = res.toolCalls || [];
    msgs.push({ role: 'assistant', content: res.content || '', toolCalls: calls.length ? calls : undefined });
    if (!calls.length) return { content: res.content || '', messages: msgs, usage, iterations: iter };
    if (iter === maxIterations) {
      return { content: (res.content || '') + '\n\n⚠️ 已达到工具调用上限 (' + maxIterations + ' 次)，停止继续调用。', messages: msgs, usage, iterations: iter };
    }
    for (const call of calls) {
      if (onEvent) onEvent({ type: 'tool_start', name: call.name, args: call.args });
      let out;
      try {
        const tool = byName.get(call.name);
        if (!tool) throw new Error('未知工具: ' + call.name);
        out = String(await tool.run(call.args || {}));
      } catch (e) { out = '工具执行失败: ' + e.message; }
      if (onEvent) onEvent({ type: 'tool_end', name: call.name, result: out.slice(0, 2000) });
      msgs.push({ role: 'tool', content: out, toolCallId: call.id, name: call.name });
    }
  }
}
module.exports = { runAgent };
