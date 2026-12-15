---
title: 'From On-Prem to Cloud: 5 Practical Lessons Learnt After Migration'
description: 'Five practices to put in place on day one of an AWS migration: least privilege, CloudFormation, CloudWatch, tested backups and cost governance.'
pubDate: 2026-12-15
tags: ['aws', 'cloud-migration', 'security', 'finops', 'talks']
draft: false
---

This year I gave a talk called **"From On-Prem to Cloud: Practical Lessons Learnt After Migration"** at two AWS Community Days, one in Indianapolis and one in the DMV (Arlington, VA). I enjoyed the hallway conversations afterwards more than the talk itself. Person after person told me about a migration that went live without trouble, followed by months of problems nobody had planned for.

Those months are the subject of the talk. Moving your workloads into AWS gets you to go-live. The habits you set up during the move decide how the next year goes, and I keep seeing teams trip over the same five.

I've kept the format from my slides: the risk first, then the approach I recommend, with examples you can copy.

> You can [download the slides here](/slides/on-prem-to-cloud.pdf).

---

## 1. Apply least privilege

**The risk: broad IAM policies.**

Mid-migration, you want things working by Friday. So someone attaches `AdministratorAccess` to a role, writes `"Action": "*"` into a policy, or sets up one IAM user for the whole team. It works, and six months later it's still there.

Overly permissive access rules create critical security holes. If an attacker gets one leaked access key or compromises one workload, they can leak your data or escalate their privileges across the account.

We moved the order service to AWS and attached `AmazonDynamoDBFullAccess` to its role. I picked that policy because it got the app reading and writing its table on day one, and the name told me it covered DynamoDB. Two months after go-live, I opened the policy JSON and read it line by line. It grants `dynamodb:*` on every resource in the account, so our service could have deleted the customers table and the payments table along with its own. I also found Lambda and SNS permissions in it: the role could create and delete functions and topics. Our app used four actions on one table: `GetItem`, `PutItem`, `UpdateItem` and `Query`. I wrote a custom policy scoped to that table and its indexes, deployed it, and the service ran the same as before.

**The approach:**

- **Apply least privilege.** Give each identity the actions it needs, on the resources it needs, and nothing more.
- **Start with AWS managed policies, then tighten them with custom policies.** Managed policies give you a reasonable starting point while you learn what a workload does. Replace them once you know.
- **Use IAM Access Analyzer.** It flags resources shared outside your account and access nobody uses. It can also read your CloudTrail activity and generate a policy from it, so you can swap a broad policy for one that matches real usage.

Here's the policy I gave the order service in place of `AmazonDynamoDBFullAccess`. It allows the four actions the app calls, on the `Orders` table and its indexes:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:Query"
      ],
      "Resource": [
        "arn:aws:dynamodb:us-east-1:123456789012:table/Orders",
        "arn:aws:dynamodb:us-east-1:123456789012:table/Orders/index/*"
      ]
    }
  ]
}
```

---

## 2. Build with CloudFormation

**The risk: manual configuration.**

On-prem, many of us configured servers by hand, and we bring that habit to the AWS Console. You click to create a VPC, click to add a security group rule, click to adjust a load balancer.

When you configure resources by hand in the Console, you have no way to recreate the environment when it breaks. Nobody on the team remembers every setting, and you can't see who changed what or why.

After the migration, someone on our team opened port 22 to `0.0.0.0/0` on a security group in the console to debug an instance, and forgot to close it. That security group belonged to one of our CloudFormation stacks. Drift detection flagged the change, and I reverted it in the template. If we had built that security group by hand, we would have had nothing to compare it against.

**The approach: set up your resources with CloudFormation.**

Write your infrastructure as templates and keep them in Git. That gives you:

- **Repeatability.** You build dev, test and prod from the same template.
- **History.** Your team reviews every change in a commit.
- **Recovery.** When an environment breaks, you redeploy the stack.
- **Safer changes.** Change sets show what a deployment will modify before it runs. Drift detection tells you when someone has edited resources in the Console.

Here's an S3 bucket with versioning and encryption that comes out identical every time you deploy it:

```yaml
AWSTemplateFormatVersion: '2010-09-09'
Resources:
  UploadsBucket:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration:
        Status: Enabled
      BucketEncryption:
        ServerSideEncryptionConfiguration:
          - ServerSideEncryptionByDefault:
              SSEAlgorithm: AES256
      Tags:
        - Key: Owner
          Value: platform-team
```

You can start small. If you built your first stacks by hand, you can import those resources into a CloudFormation stack and manage them as code from then on.

---

## 3. Use CloudWatch from day 1

**The risk: zero visibility.**

Picture a production incident at 2 a.m. with no logs and no metrics to look at. Teams end up there when they file logs, metrics and alarms under "after the migration".

After the migration, one of our scheduled jobs stopped running, and we found out three weeks later when finance asked about missing reports. We had no metric or alarm on the job, so nothing told us it had stopped. I changed each job to send a metric when it finishes and added an alarm that fires if the metric doesn't arrive.

**The approach: use CloudWatch from day 1.**

Treat observability as part of the migration plan:

- **Send your logs to CloudWatch Logs and set a retention period.** A new log group keeps data forever by default, and you pay to store all of it.
- **Install the CloudWatch agent** on your EC2 instances. AWS doesn't collect memory or disk usage without it.
- **Alarm on the metrics that matter** (errors, latency, CPU, queue depth) and route the alarms to people through SNS.
- **Build one dashboard per service** so your whole team works from the same picture during an incident.

You can define alarms in your CloudFormation templates, which means each resource ships with its monitoring:

```yaml
HighCpuAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmDescription: CPU above 80% for 10 minutes
    Namespace: AWS/EC2
    MetricName: CPUUtilization
    Dimensions:
      - Name: InstanceId
        Value: !Ref AppInstance
    Statistic: Average
    Period: 300
    EvaluationPeriods: 2
    Threshold: 80
    ComparisonOperator: GreaterThanThreshold
    AlarmActions:
      - !Ref OpsAlertsTopic
```

---

## 4. Automate your backups and test them

**The risk: false security.**

AWS markets its services as highly available, so teams assume their data is safe. Replication copies your data, and it copies your mistakes too. If someone drops a table or a bug corrupts records, replication spreads the damage to every copy within seconds.

Untested backups cause the second problem. You find out whether a restore works at the worst possible moment, in the middle of a recovery.

We had nightly snapshots for three months. The first time we restored one in a test, the app failed to start, because the snapshot didn't include the files on a second EBS volume.

**The approach: set up and test automated AWS Backup.**

- **Create AWS Backup plans** to schedule and retain backups for EC2, EBS, RDS, DynamoDB, EFS and more from one place.
- **Assign resources by tag.** A plan that covers everything tagged `backup=daily` also picks up the resources your team creates next month.
- **Copy backups to a second Region or account.** A compromised account or a regional outage then can't take your backups with it. AWS Backup Vault Lock adds another layer by blocking deletion.
- **Run restore tests.** AWS Backup's restore testing feature restores your backups on a schedule and checks the results. Agree a recovery time objective (RTO) with your team and use the tests to prove you can meet it.

---

## 5. Build in cost governance and FinOps

**The risk: uncontrolled costs.**

On-prem, you paid for hardware upfront and knew the number. In AWS, anyone with access can launch resources, and you see the total when the bill arrives. Two problems come up most:

- **Nobody knows who owns what**, so no one can say which team or project drives the spend.
- **Idle or over-provisioned infrastructure** produces bill shock: a test environment running all weekend, or an instance sized for a peak that never arrives.

Our first full month on AWS came in at $7,600, about double what we had budgeted. Finance asked which team owned the extra spend, and I couldn't answer, because we hadn't tagged anything. I spent two days in Cost Explorer matching resource IDs to people on Slack. I found a load-testing environment of eight `m5.2xlarge` instances that someone had left running for three weeks, a dozen unattached EBS volumes from instances we'd terminated, and production servers we had sized to match our old on-prem hardware, running at 15% CPU. I agreed four required tags with the team (`Owner`, `Project`, `Environment`, `CostCenter`) and added a service control policy that blocks new resources without them. I set an AWS Budgets alert at 80% of each project's monthly budget, scheduled non-production instances to stop at 7 p.m. on weekdays, and followed Compute Optimizer's recommendations to downsize six production instances. Our bill dropped to $4,720 the next month, and each team can see its own spend in Cost Explorer.

**The approach: enforce mandatory tagging, budgets and automated FinOps.**

- **Make tagging mandatory.** Agree a short list of tags with your team. Enforce them with AWS Organizations tag policies, or with a service control policy that blocks resource creation when they're missing. Then activate them as cost allocation tags in the Billing console so Cost Explorer can break down spend by them.
- **Set AWS Budgets** for each account or project, with alerts that fire well before you hit the limit.
- **Automate the routine checks.** Turn on Cost Anomaly Detection, review AWS Compute Optimizer's rightsizing recommendations each month, and schedule non-production environments to shut down outside working hours.

Design for cost the same way you design for security and availability, and bring finance in at the start.

---

## Wrapping up

The longer you leave broad permissions, hand-built resources, missing monitoring, untested backups or untagged spend in place, the more work it takes to fix them. Set these up during the migration and you avoid the cleanup.

If you're planning a migration or finished one recently, use this checklist:

- [ ] Replace broad IAM policies with least-privilege ones, using IAM Access Analyzer
- [ ] Define your infrastructure in CloudFormation and keep it in Git
- [ ] Ship logs, metrics and alarms with each service from day 1
- [ ] Automate backups with AWS Backup and run restore tests
- [ ] Enforce tagging, set budgets and automate cost checks

Thank you to the organisers and to everyone who came to the talks in Indianapolis and Arlington. I plan to write a separate post on each of these five practices. Tell me which one you want first.

_Got questions or a migration story of your own? Find me on [LinkedIn](https://www.linkedin.com/in/ikbuilds) or [GitHub](https://github.com/ik2478)._
