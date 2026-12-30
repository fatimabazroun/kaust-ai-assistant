# Suggested deployment architecture

This document describes the recommended production setup for Exa, the hardware options, and how the setup can grow
with demand. The installation steps are in [deploy.md](deploy.md); the components are described in
[architecture.md](architecture.md).

## Contents

1. [Recommended setup](#1-recommended-setup)
2. [Network and security zones](#2-network-and-security-zones)
3. [Monitoring and maintenance](#3-monitoring-and-maintenance)
4. [Hardware](#4-hardware)
5. [Lower-cost option: a 4-bit model](#5-lower-cost-option-a-4-bit-model)
6. [Estimated costs](#6-estimated-costs)
7. [Growing with demand](#7-growing-with-demand)
8. [Cloud deployment with Kubeflow, and improvements](#8-cloud-deployment-with-kubeflow-and-improvements)

## 1. Recommended setup

![Recommended setup](images/recommended_setup.png)

| Part | Runs as | Reachable from |
|---|---|---|
| HTTPS gateway | the existing KAUST web gateway, or nginx | the internet |
| `chatbot` | container, port 8000 | the gateway only |
| `vllm` | container, own GPU memory share | the chatbot only |
| `qdrant` | container, data on a volume | the chatbot and the indexer only |
| `indexer` | container, started on each docs update, then exits | none |
| GitHub runner | self-hosted runner on the server, registered to the docs repository only | outbound only |

## 2. Network and security zones

| Zone | What is in it | Access |
|---|---|---|
| Public | the chat (`/chat/stream`, `/ready`, `/feedback`, `/email-draft`), the widget files and `/mcp` | anyone, through HTTPS, with rate limits |
| KAUST only | the review page `/admin/faq` | the KAUST network, plus the admin key |
| Internal only | Qdrant, vLLM, the indexer | the server's own containers; never published |

Secrets (`KSL_HISTORY_SECRET`, `KSL_ADMIN_TOKEN`, `QDRANT_API_KEY`, `VLLM_API_KEY`) are kept in the server's `.env`
file and never committed. All controls are listed in [security.md](security.md).

## 3. Monitoring and maintenance

| Task | How |
|---|---|
| Service status | `GET /health`; the container health check uses it |
| Answers and refusals | daily review logs in `logs/chatbot/` (secrets removed, kept 90 days) |
| Security and usage | the daily security report (`observability/security_report.py`) |
| Documentation updates | automatic on each push to the docs repository; summary in `logs/update/last_summary.md`; rollback in [auto_update.md](auto_update.md#switching-back-to-the-previous-build) |
| Ready answers | monthly draft, reviewed by KSL staff on `/admin/faq` |
| Code updates | `git pull`, rebuild the image, restart the chatbot; run the test job after each change |

Day-to-day tasks are described in [deploy.md](deploy.md#looking-after-it).

## 4. Hardware

Exa needs about 37 GB of GPU memory for the models, plus working memory for the answers being written; more
working memory allows more simultaneous users.

| Part | GPU memory | How it is calculated |
|---|---|---|
| Answer model (Qwen3.8-27B, 8-bit) | about 28 GB | 27 billion weights × 1 byte each in 8-bit = about 27 GB, plus about 1 GB for the model's other parts |
| Reranker (Qwen3-Reranker-4B) | about 8 GB | measured on Ibex |
| Embedding model (Granite) | about 1 GB | measured on Ibex |
| **Models in total** | **about 37 GB** | 28 + 8 + 1 |
| Working memory, A100 80 GB (tested) | about 34 GB | vLLM is given 78% of the GPU: 80 × 0.78 = about 62 GB, minus the 28 GB answer model |
| Working memory, 48 GB GPU | about 11 GB | 48 GB minus the 37 GB of models |

| Option | GPU | Notes |
|---|---|---|
| **Recommended (tested)** | 1 × NVIDIA A100 80 GB | the tested setup: first words in 2.4 s with one user, 5.8 s with 8 users |
| Alternative | 1 × NVIDIA H100 80 GB | faster than the A100, with native 8-bit support |
| Lower cost | 1 × NVIDIA L40S or RTX 6000 Ada, 48 GB | native 8-bit support; fewer simultaneous users than the A100 |
| Lower cost | 1 × NVIDIA A40 or RTX A6000, 48 GB | runs the same setup, somewhat slower |
| More memory | 1 × NVIDIA RTX PRO 6000, 96 GB | more working memory than the A100, with native 8-bit support |

GPUs with 24 GB (such as the L4 or A10) are too small: the answer model alone needs about 28 GB.

Only the recommended option has been tested. Any other option should be checked before launch with the test job:
`sbatch --export=ALL,TESTS=all infrastructure/slurm/serve_chatbot.sbatch` on Ibex, or `python -m evaluation.checks`
against the server.

Other requirements: NVIDIA driver with CUDA 12.8, Docker with the Compose plugin and the NVIDIA Container Toolkit,
about 150 GB of disk, and outbound HTTPS to Hugging Face (first start) and GitHub (the update runner).

## 5. Lower-cost option: a 4-bit model

A 4-bit version of the answer model needs less GPU memory, so Exa can run on a cheaper GPU.

**What was tested.** A 4-bit model was used during the project, loaded inside the chatbot service
(`KSL_BACKEND=hf`, bitsandbytes). Its answers were as good as the 8-bit model's on the 200-question benchmark, but it
did not perform well on speed: it answered one question at a time, and an answer took 7 to 78 seconds. For this
reason the 8-bit model on vLLM was chosen.

**Suggested for a cheaper setup.** [RedHatAI/Qwen3.8-27B-INT4](https://huggingface.co/RedHatAI/Qwen3.8-27B-INT4), a
ready-made 4-bit version of the same model, published by Red Hat for vLLM. On vLLM it answers several questions at
once, unlike the tested 4-bit setup. It has not been tested with Exa.

| | 8-bit on an A100 (tested) | 4-bit on an L40S (estimate) | How it is calculated |
|---|---|---|---|
| GPU memory for the models | about 37 GB | about 27 GB | 4-bit model about 18 GB + search models about 9 GB |
| Working memory left for answers | about 34 GB | about 21 GB | 48 GB − 27 GB |
| Simultaneous users | 8 | about 5 | 8 × 21 ÷ 34 |
| Daily users | about 1,000 | about 650 | 5 × 120 ÷ 2 ÷ 0.15 ÷ 3 (see [Estimated costs](#6-estimated-costs)) |
| Time per word | about 14 ms | about 21 ms | model size ÷ GPU memory speed: 28 GB ÷ 2,000 GB/s; 18 GB ÷ 860 GB/s |
| First words | 2.4 s | about 3 to 4 s | about 1.5 times slower (21 ÷ 14) |
| Full answer | about 20 s | about 30 s | about 1.5 times slower |
| Cost (AWS `g6e.2xlarge`, all the time) | | about $1,640 per month | $2.24 × 730 h |

The answers start almost as quickly but take longer to finish. Before using it, run the 200-question benchmark to
check the answers and the load test to check the speed. On Ibex, both jobs take the model as a setting:

```bash
# the 200-question benchmark (answers, then judge as usual)
sbatch --export=ALL,PHASE=answers,BACKEND=vllm,KSL_MODEL=RedHatAI/Qwen3.8-27B-INT4,VLLM_QUANT=,VLLM_VENV=/ibex/user/$USER/venvs/vllm-cu12,RUNS="vllm_int4:system_prompt_scope" infrastructure/slurm/benchmark.sbatch
# the load test and the other tests
sbatch --export=ALL,KSL_MODEL=RedHatAI/Qwen3.8-27B-INT4,VLLM_QUANT=,TESTS=all infrastructure/slurm/serve_chatbot.sbatch
```

(`VLLM_QUANT=` is left empty because the model is already 4-bit).

## 6. Estimated costs

### On AWS

AWS has no instance with a single A100 80 GB, so the estimates use the two closest options. Prices are on-demand
Linux prices in US East (N. Virginia), checked in December 2026; prices in other regions, including the Middle
East, are higher. One- or three-year commitments (Savings Plans or Reserved Instances) lower the price further.

| Setup | AWS instance | GPU | Price per hour | Running all the time (730 h, 24 hours a day) | Working hours only (12 h × 22 days) | Simultaneous users (estimate) | Daily users (estimate) |
|---|---|---|---|---|---|---|---|
| Lower cost | `g6e.2xlarge` | 1 × L40S, 48 GB | $2.24 | about $1,640 per month | about $590 per month | about 3 | up to about 400 |
| Recommended | `p5.4xlarge` | 1 × H100, 80 GB | $6.88 | about $5,020 per month | about $1,820 per month | about 8 or more | up to about 1,000 |
| High demand | 2 × `p5.4xlarge` | 2 × H100, 80 GB | $13.76 | about $10,040 per month | about $3,630 per month | about 16 or more | up to about 2,000 |

Disk storage and network traffic are extra: 150 GB of disk (models about 70 GB, image about 15 GB, index, logs and
space to spare) × $0.08 per GB per month (EBS gp3) = about $12 per month; network traffic is small, as answers are
text.

**How the estimates are calculated.** All numbers in this section are estimates, not measurements.

*Monthly cost:* price per hour × hours per month (prices from the AWS on-demand price list for each instance). A month running all the time is 730 hours (24 hours × 365 days ÷ 12 months); working hours only is 264 hours (12 hours × 22 working days).

| Setup | Running all the time | Working hours only |
|---|---|---|
| `g6e.2xlarge` | $2.24 × 730 h = about $1,640 | $2.24 × 264 h (12 h × 22 days) = about $590 |
| `p5.4xlarge` | $6.88 × 730 h = about $5,020 | $6.88 × 264 h = about $1,820 |
| 2 × `p5.4xlarge` | $13.76 × 730 h = about $10,040 | $13.76 × 264 h = about $3,630 |

*Simultaneous users:* the number of answers the server writes at the same moment. The tested A100 80 GB served
8 simultaneous users with the first words in 5.8 s; the H100 has the same memory, so the same 8 is assumed. The L40S
has about 11 GB of working memory against about 34 GB on the A100 (see [Hardware](#4-hardware)): 11 ÷ 34 = about
one third, and 8 × 1/3 = about 3. Two H100
servers give twice the H100 figure (16).

*Daily users:* calculated from the simultaneous users with four assumptions:

1. An answer takes about 30 seconds when the server is busy (the measured median is 19.5 seconds on the 200-question
   benchmark, rounded up to allow for a busy server), so one answer slot handles 3,600 seconds ÷ 30 = 120 answers an
   hour.
2. The server is kept at half its capacity, so that users do not wait.
3. The busiest hour of the day carries 15% of the day's questions.
4. Each user asks 3 questions a day.

| Step | 1 × L40S | 1 × H100 | 2 × H100 |
|---|---|---|---|
| Simultaneous users | 3 | 8 | 16 |
| Answers per hour at full capacity (× 120) | 360 | 960 | 1,920 |
| Answers per hour at half capacity (÷ 2) | 180 | 480 | 960 |
| Questions per day (÷ 0.15, the busiest hour's share) | 1,200 | 3,200 | 6,400 |
| **Daily users (÷ 3 questions each)** | **about 400** | **about 1,070** | **about 2,130** |

The cost table rounds these to 400, 1,000 and 2,000. If users ask more questions per day, or the questions are
concentrated in a shorter busy period, the number of daily users is lower. Each option should be load tested before
launch.

### On Google Cloud

Google Cloud offers a single A100 80 GB, the tested GPU. Prices are on-demand prices in Iowa (us-central1), checked
in December 2026; other regions, including Dammam (me-central2), may differ. One- or three-year committed use
discounts lower the price further.

| Setup | Google Cloud machine | GPU | Price per hour | Running all the time (730 h) | Working hours only (264 h) | Simultaneous users (estimate) | Daily users (estimate) |
|---|---|---|---|---|---|---|---|
| Recommended (tested GPU) | `a2-ultragpu-1g` | 1 × A100, 80 GB | $5.07 | $5.07 × 730 = about $3,700 per month | $5.07 × 264 = about $1,340 per month | about 8 | up to about 1,000 |
| More memory | `g4-standard-48` | 1 × RTX PRO 6000, 96 GB | $4.50 | $4.50 × 730 = about $3,290 per month | $4.50 × 264 = about $1,190 per month | about 8 or more | up to about 1,000 |
| Fastest | `a3-highgpu-1g` | 1 × H100, 80 GB | $10.92 | $10.92 × 730 = about $7,970 per month | $10.92 × 264 = about $2,880 per month | about 8 or more | up to about 1,000 |

Disk storage is extra: 150 GB × $0.10 per GB per month (balanced persistent disk) = about $15 per month.

The user estimates use the same calculation as for AWS ([On AWS](#on-aws)): 8 simultaneous
users × 120 answers per hour ÷ 2 ÷ 0.15 ÷ 3 questions = about 1,070 daily users. The A100 figure comes from the load
test; the other two have at least the same GPU memory, so at least the same number is assumed until they are tested.

## 7. Growing with demand

| Stage | When | Setup |
|---|---|---|
| 1. One GPU server | launch | the recommended setup above (Docker Compose, `infrastructure/docker/`) |
| 2. Two GPUs | waiting times rise above about 8 simultaneous users | vLLM on the first GPU, the search models on the second (`SEARCH_GPU=1`, tested on Ibex) |
| 3. Kubernetes | several servers, or high availability is needed | several copies of the chatbot and of vLLM behind one address (`infrastructure/kubernetes/`); a shared answer cache (Redis) across copies |

Qdrant stays a single instance at the current size of the documentation.

## 8. Cloud deployment with Kubeflow, and improvements

The same design runs on Google Cloud or AWS; only the cloud services around the Kubernetes cluster change.

![Suggested deployment of Exa on Google Cloud](images/deployment_google_cloud.png)

![Suggested deployment of Exa on AWS](images/deployment_aws.png)

| Part | Google Cloud | AWS |
|---|---|---|
| HTTPS entry point | Cloud Load Balancing | Application Load Balancer |
| Kubernetes cluster | GKE | Amazon EKS |
| Semantic cache | Memorystore for Redis | ElastiCache for Redis |
| Logs, feedback and training data | Cloud Storage | Amazon S3 |
| Dashboards and alerts | Cloud Monitoring | Amazon CloudWatch |
| GPUs that scale down after hours | GPU node pool | GPU node group (Karpenter) |

**How a question flows.** Users reach Exa through the load balancer (HTTPS). The Exa service runs on the Kubernetes
cluster: it checks the question, searches Qdrant, and asks the answer model, which KServe runs on a GPU. Every
question and its thumbs up or down ("How did I do?") is saved, with secrets removed, in cloud storage.

**Kubeflow components.**

| Component | Role for Exa |
|---|---|
| KServe | serves the answer model (Qwen3.8-27B on vLLM) and splits traffic between v1 and v2 |
| Kubeflow Pipelines | runs the evaluation harness (the 200-question benchmark and the test job) on every new version |
| Kubeflow Trainer | runs fine-tuning on the new training data, if fine-tuning is used |
| Model Registry | records each version (v1, v2) with its scores, so any version can be restored |

The improvement path: new data from storage goes to Kubeflow Pipelines; if fine-tuning is used, Kubeflow Trainer
produces v2; v2 is recorded in the Model Registry and deployed to KServe for the shadow test and the canary.

**v1 and v2.** v1 is the version of Exa in use. v2 is a new version to try, for example with new instructions, a
4-bit model or a fine-tuned model. A new version is never given to everyone at once:

1. **Shadow test** (new): v2 receives a copy of real questions, but users see only v1's answers. The two are compared
   privately.
2. **Canary deployment:** a small share of users, for example 10%, gets v2's answers; the rest still get v1.
3. **Decision:** if v2's scores and feedback are the same or better, everyone moves to v2, and v2 becomes the new v1.
   Otherwise v2 is switched off.

**Suggested improvements** (marked NEW in the figure):

| Improvement | What it does | Why |
|---|---|---|
| Shadow test | tests v2 on real questions before any user sees its answers | no user ever sees a worse version |
| Semantic cache (Redis) | questions with the same meaning, worded differently, get the saved answer at once | documentation questions repeat often, so many answers can be reused: faster answers and less GPU use |
| Growing test set | real questions from the logs are added to the benchmark over time; the default control set stays fixed | the tests stay close to what users actually ask |
| Cloud Monitoring or CloudWatch | a dashboard of speed, refusals, thumbs down, GPU use and cost, with alerts | problems are seen early, for example more thumbs down after a docs update |
| GPUs that scale down | the GPU is switched off outside working hours | about a third of the cost of running all the time (see [Estimated costs](#6-estimated-costs)) |

**Recommendation: model routing.** Simple questions (for example "How do I log in to Ibex?") could go to a smaller,
cheaper model, keeping Qwen3.8-27B for harder ones. This lowers GPU cost; the smaller model would have to pass the same
benchmark first.

**Fine-tuning later.** Fine-tuning the base model did not improve answers in the earlier experiments, so Exa uses
the base model. Real questions from the logs may give better training data in future. A fine-tuning run is billed
only while it runs, so its cost is the price per hour × the length of the run. For example, a 10-hour run costs:

| Machine | Price per hour | 10-hour run |
|---|---|---|
| Google Cloud `a2-ultragpu-1g` (1 × A100, 80 GB) | $5.07 | $5.07 × 10 = about $51 |
| Google Cloud `a3-highgpu-1g` (1 × H100, 80 GB) | $10.92 | $10.92 × 10 = about $109 |
| AWS `p5.4xlarge` (1 × H100, 80 GB) | $6.88 | $6.88 × 10 = about $69 |

The length of a run depends on the amount of training data and the method (for example LoRA); it is measured on a
short test run first. On Ibex, the same run uses KAUST's own GPUs.

