---
title: "Understanding Cloud Service Models and Deployment Architectures: A Practical DigitalOcean Case Study"
description: "Learn the four essential characteristics of cloud computing and the differences between IaaS, PaaS, and SaaS, then provision an IaaS Droplet connected to a PaaS managed database with doctl in a hands-on DigitalOcean case study."
tags:
  - cloud-computing
  - conceptual
  - ubuntu
  - databases
  - getting-started
keywords:
  - IaaS vs PaaS vs SaaS
  - cloud service models
  - cloud deployment models
  - doctl droplet create
  - DigitalOcean managed database
difficulty: beginner
content_type: tutorial
software_versions:
  - Ubuntu 24.04
  - doctl 1.104+
  - MySQL 8
author: "techapplied"
license: "CC BY-NC-SA 4.0"
---

# Understanding Cloud Service Models and Deployment Architectures: A Practical DigitalOcean Case Study

## Introduction

Cloud computing is primarily an economic and operational model built on established virtualization and networking technologies. It allows organizations to consume computing power, storage, and application platforms as a utility—much like electricity or water—without investing in physical data center infrastructure.

In this tutorial, we will explore the core characteristics of cloud computing (On-Demand Self-Service, Measured Service, Resource Pooling, and Elasticity) and examine the three primary cloud service models (**IaaS**, **PaaS**, and **SaaS**) alongside deployment architectures (**Public**, **Private**, and **Hybrid**).

Finally, we will put these concepts into practice through a hands-on case study by provisioning an **IaaS** Droplet and connecting it to a **PaaS** Managed Database on DigitalOcean.

---

## The Four Essential Characteristics of Cloud Computing

1. **On-Demand Self-Service**: Users can request and provision infrastructure (e.g., Virtual Machines, block storage) instantly via an API, CLI, or web interface without human interaction from the provider.
2. **Measured Service (Pay-as-You-Go)**: Metering mechanisms track exact resource utilization (CPU hours, bandwidth, storage gigabytes), ensuring billing reflects actual consumption.
3. **Resource Pooling (Multi-Tenancy)**: Physical hardware is shared across multiple tenants dynamically while maintaining logical isolation, maximizing hardware utilization.
4. **Elasticity**: Resources scale up or down dynamically to accommodate demand fluctuations (e.g., seasonal traffic spikes).

---

## Comparing Cloud Service Models

| Model | Full Name | Responsibilities Managed by You | Responsibilities Managed by Provider | Ideal Target Audience | DigitalOcean Example |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **IaaS** | Infrastructure as a Service | OS configuration, Middleware, Runtimes, App Code, Data | Virtualization, Hardware, Storage, Physical Networking | System Administrators, Infrastructure Engineers | DigitalOcean Droplets, Block Storage, VPC |
| **PaaS** | Platform as a Service | Application Code, High-Level Data Schema | OS Patching, Middleware, Runtimes, DB Engine, Hardware | Software Developers, DevOps Teams | DigitalOcean App Platform, Managed PostgreSQL/MySQL |
| **SaaS** | Software as a Service | User Access, Content, Application Settings | Everything (Code, Runtime, Scaling, Infrastructure) | End Users, Business Operations | Managed Webmail, Google Workspace, Office 365 |

---

## Cloud Deployment Modes

* **Public Cloud**: Infrastructure is owned by a third-party vendor and shared across public tenants via the internet (e.g., DigitalOcean, AWS).
* **Private Cloud**: Infrastructure is dedicated exclusively to a single organization to comply with strict legal, regulatory, or sovereignty constraints.
* **Hybrid Cloud**: Combines private and public infrastructure. A common use case is running baseline secure workloads on a private cluster while bursting temporary traffic spikes ("cloud bursting") into a public cloud during peak loads (e.g., holiday sales).

---

## Hands-On Case Study: Provisioning IaaS + PaaS Architecture on DigitalOcean

In this practical scenario, we will demonstrate the difference between **IaaS** and **PaaS** by deploying a Web Server (IaaS) connected to a Managed MySQL Database (PaaS).

### Step 1 — Provisioning the IaaS Web Server (Droplet)

Using the DigitalOcean CLI (`doctl`), create an Ubuntu 24.04 Droplet representing our Infrastructure-as-a-Service tier:

```bash
doctl compute droplet create web-iaas-node \
    --region nyc3 \
    --size s-1vcpu-2gb \
    --image ubuntu-24-04-x64 \
    --wait
```

### Step 2 — Provisioning the PaaS Managed Database

Next, provision a managed MySQL database representing Platform-as-a-Service, where DigitalOcean handles underlying OS maintenance, backups, and database engine updates:

```bash
doctl database create app-paas-db \
    --engine mysql \
    --region nyc3 \
    --size db-s-1vcpu-1gb \
    --num-nodes 1
```

### Step 3 — Verifying Resource Isolation and Elasticity

1. SSH into your IaaS Droplet to inspect operating system access:

   ```bash
   ssh root@<YOUR_DROPLET_IP>
   ```

   Notice that you have full root access to configure the Linux kernel, install system packages, and manage middleware.

2. Inspect the PaaS connection details:

   ```bash
   doctl database show app-paas-db
   ```

   Notice that DigitalOcean gives you database connection strings, but restricts root SSH access to the underlying database host.

## Conclusion

Understanding the distinction between IaaS, PaaS, and SaaS allows cloud architects to make informed trade-offs between system control and operational overhead. By combining IaaS Droplets for custom application logic with PaaS Managed Databases for state management, teams can achieve high reliability while minimizing system administration burdens.
