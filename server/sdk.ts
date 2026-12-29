import { Agent, OpenAIProvider, Runner, tool, type AgentInputItem } from '@openai/agents';
import OpenAI from 'openai';
import { z } from 'zod';

type DrawingRun = {
  model:string; instructions:string; instruction:string; image?:string;
  canvas:object; schema:z.ZodType; maxOutput:number; signal:AbortSignal;
  timeoutSeconds:number; retries:number; baseURL:string; apiKey?:string;
};

/** Run a bounded, structured drawing agent. Tools only expose read-only canvas information. */
export async function runDrawingAgent(options:DrawingRun) {
  const client=new OpenAI({apiKey:options.apiKey||'local',baseURL:options.baseURL,
    timeout:options.timeoutSeconds*1000,maxRetries:options.retries});
  const provider=new OpenAIProvider({openAIClient:client,useResponses:true});
  const inspect=tool({name:'inspect_canvas',description:'Read the canvas dimensions and reference pixel statistics.',
    parameters:z.object({}),execute:async()=>JSON.stringify(options.canvas)});
  const agent=new Agent({name:'Lighter pixel artist',instructions:options.instructions,model:options.model,
    outputType:options.schema,tools:[inspect],modelSettings:{maxTokens:Math.floor(options.maxOutput/2)}});
  const content:Extract<AgentInputItem,{role:'user'}>['content']=[{type:'input_text',text:options.instruction}];
  if(options.image)content.push({type:'input_image',image:options.image});
  const input:AgentInputItem[]=[{role:'user',content}];
  const runner=new Runner({modelProvider:provider,tracingDisabled:true});
  try {
    const result=await runner.run(agent,input,{signal:options.signal,maxTurns:2});
    return {output:result.finalOutput,usage:{input:result.state.usage.inputTokens,output:result.state.usage.outputTokens}};
  } finally {await provider.close();}
}
