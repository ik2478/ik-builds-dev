---
title: 'Cloud Checkup, part 1: Turning my AWS migration lessons into an AI agent'
description: 'Why I built a Java AI agent that audits an AWS account against five post-migration practices, how it fits together, and what it costs to run.'
pubDate: 2026-12-19
tags: ['java', 'spring-ai', 'aws', 'kubernetes', 'ai-agents', 'cloud-checkup']
draft: false
---

At two AWS Community Days this year I gave a talk on five practices to put in place after you migrate to AWS. I wrote them up in [From On-Prem to Cloud: 5 Practical Lessons Learnt After Migration](/blog/on-prem-to-cloud-lessons/):

1. Apply least privilege
2. Build with CloudFormation
3. Use CloudWatch from day 1
4. Automate your backups and test them
5. Build in cost governance and FinOps

To check your own account against that list by hand, you'd spend an afternoon clicking through the AWS console. I'm building **Cloud Checkup** so you can ask an AI agent instead. It runs the checks and explains the results in plain English.

I'm writing up the build as a five-part series, starting with the design and the running costs. You can follow the code on GitHub at [ik2478/cloud-checkup](https://github.com/ik2478/cloud-checkup).

## What it does

You open a web page and ask a question about your AWS account, such as *"Which IAM policies have wildcard permissions?"* The agent picks a check, runs it, and names each affected resource with the risk and a fix.

![The Cloud Checkup web UI with a question about wildcard IAM policies](/blog/cloud-checkup-ui.png)

Each check makes read-only API calls, so the agent has no way to change your account.

## How it fits together

Cloud Checkup is two small Spring Boot services and a model on Amazon Bedrock:

```
You (web UI)
   │
   ▼
agent  ── Spring Boot + Spring AI 2.1 ──► Amazon Bedrock (Claude Sonnet 4.6)
   │
   │  MCP over Streamable HTTP (POST /mcp)
   ▼
tools  ── Spring Boot MCP server ──► your AWS account (read-only API calls)
```

The **agent** serves the web UI and an `/api/ask` endpoint. It sends your question to Claude on Bedrock, along with a list of the tools it can call.

The **tools** service is an MCP server. MCP (Model Context Protocol) is a standard way for an AI model to discover and call tools. I write each AWS check as one Java method with an `@McpTool` annotation, like the first one:

```java
@McpTool(
        name = "find_wildcard_iam_policies",
        description = "Scans the customer managed IAM policies in this AWS account and returns the ones whose "
                + "default version allows every action (\"Action\": \"*\"), uses NotAction with Allow, or allows "
                + "a whole service (for example \"s3:*\") on every resource. Read-only.")
public WildcardReport findWildcardIamPolicies() {
```

Claude reads that description to decide when to call the tool, so I spent as long on the wording as on the code.

### Why two services and not one

I could have put the tools inside the agent. I kept them separate for three reasons:

- **Each service gets its own permissions.** The agent can call Bedrock and nothing else. The tools service can read IAM policies and nothing else. If someone tricked the model, they'd still get nothing beyond those read-only calls. I'm following lesson 1 from my own talk here.
- **I add checks without touching the agent.** I write a new `@McpTool` method, restart the tools service, and the agent finds the new tool on its next startup.
- **You can reuse the tools.** Any MCP-compatible client can connect to the same server.

### Why Spring AI

I looked at three options:

| Option | For | Against |
| --- | --- | --- |
| Spring AI 2.1 | The Spring Boot style I already use; MCP support built in | APIs changed between 1.x and 2.0 |
| LangChain4j | A popular plain-Java library | Another API to learn next to Spring |
| kagent | Kubernetes-native; agents are defined as CRDs | Agents aren't Java code |

kagent is a CNCF Sandbox project and worth a look if you'd rather define agents in YAML. I chose Spring AI because I wanted readers to see every step in Java code they can run and change.

## Running it on Kubernetes

I install both services with one Helm chart. On Amazon EKS, **EKS Pod Identity** gives each pod its own IAM role, so you store no access keys in the cluster.

The MCP endpoint has no login of its own. To protect it, I keep the tools service private (a ClusterIP service) and add a NetworkPolicy that lets only the agent pods reach it.

## What it costs

I set myself a budget of $20 a month, and three decisions came out of it.

**The model.** I planned to use Claude Opus 5.5, but my account needed Bedrock model access before it could call Opus. I switched the default to Claude Sonnet 4.6, which also costs less per token. I capped each answer at 1,500 output tokens, and you can swap the model with one environment variable.

**The cluster.** AWS charges about $73 a month for an EKS control plane, before you add any nodes. An always-on cluster would cost more than three times my budget. So I develop on a local Kubernetes cluster on my Mac with the same Helm chart, and I create an EKS cluster only for testing and demos, then delete it.

**A budget alert.** I set an AWS Budgets alert at $20 before I deployed anything, following lesson 5 from my talk.

## The first check

The first check covers lesson 1, least privilege. `find_wildcard_iam_policies` reads the customer-managed IAM policies in your account and flags three patterns:

- `"Action": "*"`, which allows every action
- `NotAction` combined with `Allow`, which allows everything except what's listed
- A whole service on every resource, such as `"dynamodb:*"` with `"Resource": "*"`

I ran it against my own account first. It scanned my customer-managed policies and found nothing to flag.

To see a finding, I created a test policy called `LambdaAllAccess` that allows every Lambda action on every resource:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "VisualEditor0",
      "Effect": "Allow",
      "Action": "lambda:*",
      "Resource": "*"
    }
  ]
}
```

I asked the agent the same question again. This time it scanned five policies and flagged `LambdaAllAccess`. It explained that anyone with the policy could create, update, invoke or delete any Lambda function in the account, and it suggested replacing `lambda:*` with the specific actions the role needs, such as `lambda:InvokeFunction` on named function ARNs. It also noticed the policy had no attachments, so nothing used it yet, and recommended tightening or deleting it before someone attaches it. The other four policies came back clean.

![Cloud Checkup flagging the LambdaAllAccess test policy for allowing lambda:* on every resource](/blog/cloud-checkup-result.png)

## What's next

1. **Why I'm building it and how I designed it** (this post)
2. Building the agent with Spring AI and Bedrock
3. Writing read-only AWS checks as MCP tools in Java
4. Deploying to Amazon EKS with Helm and Pod Identity
5. Running it in production: tracing, token costs and budgets

Before part 2, I'll add the second check: CloudWatch log groups with no retention period. Then I'll walk through the agent code.

If you try [Cloud Checkup](https://github.com/ik2478/cloud-checkup) on your own account, tell me which check you want next.
