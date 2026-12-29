import { Agent, OpenAIProvider, Runner, type AgentInputItem } from '@openai/agents';
import OpenAI from 'openai';
import { z } from 'zod';

type DrawingRun = {
  model:string; instructions:string; instruction:string; image?:string;
  canvas:object; schema:z.ZodType; maxOutput:number; signal:AbortSignal;
  timeoutSeconds:number; retries:number; baseURL:string; apiKey?:string;
};

/** Run one structured drawing response within the allocated output budget. */
export async function runDrawingAgent(options:DrawingRun) {
  let incompleteReason:string|undefined;
  const client=new OpenAI({apiKey:options.apiKey||'local',baseURL:options.baseURL,
    timeout:options.timeoutSeconds*1000,maxRetries:options.retries,fetch:async(input,init)=>{
      const response=await fetch(input,init);
      if(response.ok) {
        const data=await response.clone().json().catch(()=>null) as {status?:string;incomplete_details?:{reason?:string}}|null;
        if(data?.status==='incomplete')incompleteReason=data.incomplete_details?.reason??'unknown';
      }
      return response;
    }});
  const provider=new OpenAIProvider({openAIClient:client,useResponses:true});
  const agent=new Agent({name:'Lighter pixel artist',instructions:options.instructions,model:options.model,
    outputType:options.schema,modelSettings:{maxTokens:options.maxOutput}});
  const content:Extract<AgentInputItem,{role:'user'}>['content']=[{type:'input_text',text:options.instruction+'\nCanvas statistics: '+JSON.stringify(options.canvas)}];
  if(options.image)content.push({type:'input_image',image:options.image});
  const input:AgentInputItem[]=[{role:'user',content}];
  const runner=new Runner({modelProvider:provider,tracingDisabled:true});
  try {
    const result=await runner.run(agent,input,{signal:options.signal,maxTurns:1});
    return {output:result.finalOutput,usage:{input:result.state.usage.inputTokens,output:result.state.usage.outputTokens}};
  } catch(error) {
    if(incompleteReason==='max_output_tokens')
      throw new Error('Drawing exceeded the output token limit. Increase Token limit in Generation settings → Provider & limits, or simplify the request.',{cause:error});
    if(incompleteReason)
      throw new Error('The provider returned an incomplete drawing ('+incompleteReason+'). Try again or check the provider configuration.',{cause:error});
    throw error;
  } finally {await provider.close();}
}
