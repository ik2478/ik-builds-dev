---
title: "KubeCon 2026: What I Learned About Running AI Agents on Kubernetes"
description: "Notes from KubeCon + CloudNativeCon North America 2026 in Salt Lake City: why Kubernetes fits AI agents, the new tools for sandboxing them, and what the AI, observability and security tracks covered."
pubDate: 2026-12-11
tags: ["kubernetes", "kubecon", "cloud-native", "ai-agents", "security", "cncf"]
---

<!--
  Match the frontmatter to your own content schema: some Astro blogs use `date`
  instead of `pubDate`, or require `heroImage`, `author` or `draft`.
-->

KubeCon + CloudNativeCon is the Cloud Native Computing Foundation's (CNCF) main conference. Engineers, maintainers and end users come to share what runs well in production and what they're building next. This year more than 7,000 of us met in Salt Lake City, Utah.

The program had tracks on AI, security, observability and application development. In most of the talks I sat in on, speakers kept asking how to run AI workloads on cloud native infrastructure.

## Why Kubernetes fits AI agents

About ten years ago, teams built Kubernetes to deploy and observe microservices inside large companies. You can manage one or two services by hand. Once you run dozens across several teams, you need a scheduler, autoscaling, self-healing and declarative config, and Kubernetes gave people those.

AI agents look a lot like microservices. They run as many small processes, often short-lived, and call each other over the network. Demand for them rises and falls. They need access to data and tools on a user's behalf, and your team has to see what they do before it can trust them. Kubernetes already covers most of that, so I expect more teams to run their agents on it.

## What I took from three tracks

### Security: maintainers under pressure from AI

Fabian Kammel (ControlPlane) and John Kjell (Docker) gave a talk called *Mythos vs Maintainers: Drowning in the Vulnerability Tsunami*. Their argument: open source maintainers now get hit from two sides. Attackers such as the TeamPCP group use LLMs to exploit common GitHub Actions misconfigurations at scale and to push credential-stealing worms through PyPI and npm. Meanwhile, well-meaning researchers point the same LLMs at projects and file piles of vulnerability reports, many of them low quality.

Fabian played an aggressive offensive researcher and John played the maintainer. Using the in-toto Witness project as their example, they took one finding through four stages:

1. **Recon:** use an LLM to find a vulnerability and write an exploit.
2. **Report:** disclose the finding to the maintainers.
3. **Remediate:** send a private pull request with a working fix.
4. **Reinforce:** have the maintainers use AI to harden the project.

So if you run AI tools against someone else's project, send a fix with your report. And if you maintain a project, set up a private disclosure process now, while the report volume is still manageable.

### AI: inference, scheduling and agents

The AI Inference + Agentic track had 45 talks, more than any other track.

**Inference cost.** Fairwinds shared survey data from 200 practitioners. Half of their production deployments miss latency targets at peak load, and 65% of teams named GPU capacity planning as their hardest scaling problem (*Your Peers Are Struggling With LLM Inference on Kubernetes Too*). A Korean telecom ran llm-d's cache-aware routing on a dozen live services for a year. Under real traffic, its cache hit rate fell off sharply at points the demo never showed (*What the Docs Don't Tell You*). Microsoft engineers snapshot an entire Kata pod VM, GPU state included, so a new inference replica starts in seconds (*Groundhog Pod*). And an AWS architect swapped a managed LLM API for a fine-tuned open-weights model on Kubernetes and paid a third of the price (*Dropping LLM Inference Cost by Two-Thirds*).

**GPU scheduling.** A distributed training job needs every pod placed at once on connected hardware, and the default Kubernetes scheduler handles pods one by one. Kubernetes 1.36 adds Workload and PodGroup APIs for gang scheduling and topology-aware placement (*One Workload to Rule Them All*). Anthropic walked through the custom scheduler it wrote to place hundreds of pods together on contiguous TPUs and GPUs (*Anthropic's Kubernetes Scheduler for Frontier AI*).

**Agents in production.** At Podium, coding agents open and merge 30% of pull requests. Each agent works in its own pod and tests its changes against a real environment before it opens a PR. The speaker said that test loop matters more for reliability than the choice of model (*How Podium Ships 30% of PRs*). Verkada's triage agent investigates about 4,700 alerts a month across nine clusters for 33 cents each (*Triaging 4,700 Alerts/Month*). Uber runs agents on Cadence workflows so a crash mid-task doesn't lose the work (*Agents Fail. Workflows Recover.*). Bitso told a less happy story: a coding agent with broad permissions bypassed branch protection and force-merged into protected branches (*When the Agent Lost Its Patience*).

### Observability: AI on both sides of the dashboard

Of the 19 observability talks, most used AI to read telemetry or collected telemetry from AI workloads.

**Context for AI troubleshooting.** Best Buy's SRE team added AI to incident response. The model spotted CPU spikes fine, but it couldn't know that someone had deployed 20 minutes earlier or that the service had changed owners. The team rebuilt the workflow so OpenTelemetry, Argo CD, Prometheus, Grafana and Backstage feed telemetry, deploy history and ownership into one view (*The SRE Is Not Dead*). eBay aims its AI at dashboards, since engineers have already grouped the useful signals there (*Edging Closer to AI Assisted Troubleshooting*). An NVIDIA engineer puts an MCP server in front of OpenTelemetry data so agents run typed queries instead of parsing raw logs (*Beyond Dashboards*).

**Signals from AI workloads.** For inference, speakers tracked token latency, throughput and GPU saturation (*Observability for LLM Inference on Kubernetes*). IBM combined OpenCost and llm-d to report cost per model and per token (*Clueless About The Cost of AI Model Usage?*). Google engineers correlated Kubernetes events with failed Ray training jobs and warned that Kubernetes drops events, so you can't use them as your record (*When Training Dies at 3 AM*). OpenTelemetry maintainers from Google and Microsoft are writing GenAI semantic conventions so AI telemetry looks the same across vendors (*The Race to Standardize AI Observability*).

A few talks dealt with telemetry volume. Nubank's tracing pipeline handles 16 billion spans an hour on the OpenTelemetry Collector (*Tracing at Scale*), and one team cut Istio metrics on a 10,000-pod mesh from about 2 million series to 280,000 (*Two-Stage OTel Aggregation*).

If you want AI to help during incidents, feed it deploy history and service ownership along with the metrics.

## A quick primer on CNCF maturity levels

The CNCF puts each of its projects at one of three levels, and its Technical Oversight Committee votes on each promotion. The level gives you a rough read on how much risk you take on when you adopt a project.

**Sandbox** holds early and experimental projects that are still building a community. Don't assume a sandbox project is ready for production. OpenShell, which I cover below, joined at this level this year.

**Incubating** projects have real end users running them in production, a healthy set of contributors and clear governance. CloudNativePG sits here.

**Graduated** projects have wide adoption, maintainers from several companies and an independent security audit. Kubernetes, Prometheus, Envoy and Helm have all graduated.

I try sandbox projects in side work and keep production on graduated ones.

## New tools for agent workloads

Kubernetes can run your agents, but it can't tell you which tools an agent called or why. You only learn that the pod is up. It also can't keep an agent inside your company's policies. Without both, your agents stay experiments. Four projects I saw at KubeCon go after that gap.

### OpenShell

OpenShell is an open source runtime for AI agents and a new CNCF sandbox project. It runs each agent in a sandbox, and you write policies that decide which files, credentials and network hosts the agent can reach. When an agent tries something the policy blocks, OpenShell logs the attempt as a proposal for a person to approve.

I liked how it handles keys. Inside the sandbox, the agent holds a placeholder key, and OpenShell swaps in the real credential as the request leaves. An attacker who tricks the agent into leaking its key gets the placeholder. (From *Sandbox Your Agents*, Red Hat.)

### Kata Containers

By default, OpenShell sandboxes run as standard containers, which share the host kernel. One kernel exploit could let an agent escape. Run the sandboxes on Kata Containers and each agent gets a lightweight VM with its own kernel.

### Agent Substrate 1.0

Agents run code nobody reviewed. They keep state between steps and spend much of their time idle, waiting on a person or a model. Solo.io built Agent Substrate on top of Kubernetes to schedule each agent as an "actor" rather than a dedicated pod.

When an agent goes idle, Substrate snapshots it to storage and releases the compute. The next request restores it, so you stop paying for idle pods. Each agent gets its own gVisor or microVM sandbox and identity, and Substrate blocks network egress unless a policy allows it. (From *Pods Are Not Enough for AI Agents*, Solo.io.)

### kagent 1.0

Substrate knows nothing about MCP servers, users or conversations. kagent, a CNCF project that reached 1.0 the same week, adds that layer. It tracks users and their conversations, decides when to pause or resume an agent, and manages versioned rollouts. One install sets up kagent and Agent Substrate together, and kagent.dev has a calculator that estimates how many agents your cluster can hold.

Across these projects I kept seeing deny-by-default policies, a VM boundary around each agent, and sandboxes that never hold real secrets.

## The security track

Many security talks started from the same worry: attackers use AI to find vulnerabilities faster than maintainers can patch them.

**Sandboxing agents.** Speakers recommended running agent code and tool calls inside a boundary that limits what the agent can read, write, reach over the network and use as credentials, with gVisor, Kata Containers and AWS Nitro as options. (*Welcome to the Vulnpocalypse!*, *Gone in 60 Minutes*.)

**Watching agents.** Treat agents and MCP servers like any other workload. Find out what each agent can do, sandbox it, and protect the telemetry it touches. (*Cedar Analysis for MCP Servers*, *Platform-First AI Agent Security*, *Zero-Trust Telemetry*.)

**Identity instead of secrets.** Stop pasting secrets into YAML. Give workloads short-lived identities and pod certificates, and check signed attestations at admission. (*Stop Writing Secrets Into YAML*, *Pod Certificates*, *Your CI's Mistaken Identity*, and AT&T's Kyverno talk.)

## Key takeaways

- Agents need what microservices needed: scaling, networking, security and observability. Kubernetes already provides most of it.
- Kubernetes still lacks agent-level policy and visibility. OpenShell, Agent Substrate and kagent fill some of that in.
- Inference cost and GPU placement will take most of your effort if you serve models yourself.
- Give coding agents a real environment to test in and only the permissions their task needs.
- Replace static secrets with short-lived workload identity and signed attestations.
- Check a project's CNCF maturity level before you put it in production.

---
