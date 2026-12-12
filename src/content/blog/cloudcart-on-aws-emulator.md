---
title: 'Building an AWS App Without an AWS Account: CloudCart on AWS Emulator'
description: 'How I built a Spring Boot and React store on DynamoDB and S3, and tested all of it on my laptop.'
pubDate: 2026-12-06
tags: ['aws', 'java', 'spring-boot', 'dynamodb', 'software-testing']
---

*Originally published on [Medium](https://medium.com/@ik247/building-an-aws-app-without-an-aws-account-cloudcart-on-aws-emulator-3911a08bd259).*

## Building without an AWS account

I built a full e-commerce app on Amazon DynamoDB and Amazon S3 without making a single call to real AWS. Everything ran on my laptop against AWS Emulator, and the same code would run against the cloud once I changed a few environment variables.

For local AWS development, you get two bad options. You can test against a real account and pay for it, share it with teammates and clean up after every run. Or you can mock the SDK and hope your mocks behave like the real service.

I wanted real SDK calls and real errors without spending money or risking production. I got it by building CloudCart, a small store with a Spring Boot backend and a React frontend, against AWS Emulator.

## About AWS Emulator

AWS Emulator is an open-source tool from AWS that serves AWS service APIs locally over HTTPS, on `127.0.0.1:9297` by default. The source is on GitHub at [aws/aws-emulator](https://github.com/aws/aws-emulator). It runs natively on Linux, and on macOS and Windows it runs in a Docker container.

When it starts, it writes a config file, a credentials file and a CA certificate for that run. The AWS CLI and SDKs work unchanged once a few environment variables point at those files. Every request runs in a local account, `000000000000`, so one identity check tells you whether you are talking to the emulator or to real AWS.

I kept using it for six reasons:

- **No AWS account needed.** You create nothing in AWS, so you have nothing to pay for or tear down.
- **Fast feedback.** My whole backend test run, DynamoDB and S3 included, took about 6 seconds.
- **Real SDK behavior.** The SDK signs each request with SigV4 and the emulator checks the signature, so my client code took the same paths it takes in the cloud.
- **Same code in every environment.** Only the endpoint and credentials change, and both come from environment variables.
- **A clean slate on demand.** State lives in memory, so restarting the emulator resets everything.
- **CI friendly.** A pipeline can start a container, run the tests and throw it away.

## The app: CloudCart

CloudCart is a small online store. Shoppers browse a product grid, search, filter by category and fill a cart. An admin page adds, edits and deletes products and uploads their images. On first start, the backend creates its table and bucket and seeds eight sample products, each with a generated SVG image.

- **Frontend:** React 18 and Vite. Storefront, cart and admin page; proxies `/api` to the backend.
- **Backend:** Java 21 and Spring Boot 4. REST API under `/api/products`.
- **AWS client:** AWS SDK for Java v2. DynamoDB enhanced client and S3 client.
- **Data:** Amazon DynamoDB. Table `cloudcart-products`, partition key `id`.
- **Images:** Amazon S3. Bucket `cloudcart-images`, one object per product image.
- **Local AWS:** AWS Emulator in Docker. Serves DynamoDB and S3 on `https://127.0.0.1:9297`.

The browser never calls S3. It loads images from `/api/products/{id}/image`, and the backend streams them from the bucket. This way the browser never needs the emulator's certificate, and the bucket stays private.

## Architecture

![CloudCart architecture: the browser calls the Vite dev server, which proxies /api to the Spring Boot backend; the backend reads and writes DynamoDB and S3 on AWS Emulator in Docker](/blog/cloudcart-architecture.png)

The emulator writes a fresh config, credentials file and CA certificate on every start, and the backend reads them when it starts.

## Step 1: Run the emulator and connect the AWS CLI

On macOS there is no prebuilt image, so you build one from the emulator’s Linux package. This Dockerfile picks the package for your CPU:

```dockerfile
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
ARG TARGETARCH
RUN case "$TARGETARCH" in arm64) a=aarch64 ;; amd64) a=x86_64 ;; *) exit 1 ;; esac \
    && curl -fsSLo /tmp/aws-emulator.rpm \
       "https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-$a.rpm" \
    && rpm -i /tmp/aws-emulator.rpm && rm /tmp/aws-emulator.rpm \
    && mkdir -p /home/emulator && chown 1000 /home/emulator
USER 1000
ENV HOME=/home/emulator
ENV PATH=/opt/aws-emulator/bin:$PATH
EXPOSE 9297
ENTRYPOINT ["aws-emulator", "-b", "0.0.0.0"]
```

Build it, then run it with the port published on loopback only, so nothing else on your network can reach it. The mounted folder is where the emulator writes that run’s config, credentials and certificate.

```bash
docker build -t aws-emulator .

mkdir -p ~/.aws/emulator/9297
docker network create aws-emulator
docker run -d --rm --name aws-emulator --network aws-emulator \
  --cap-drop ALL --security-opt no-new-privileges --read-only \
  -p 127.0.0.1:9297:9297 \
  -v "$HOME/.aws/emulator/9297:/home/emulator/.aws/emulator/9297" \
  aws-emulator
```

Next, put the connection settings in an env file, `~/.aws/emulator/9297.env`. The `unset` line is required: the SDK prefers environment credentials over the credentials file, so without it the SDK would send your real keys to the emulator.

```bash
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=$HOME/.aws/emulator/9297/emulator_credentials
export AWS_CONFIG_FILE=$HOME/.aws/emulator/9297/config
export AWS_CA_BUNDLE=$HOME/.aws/emulator/9297/ca.pem
export AWS_REGION=us-east-1
export AWS_EC2_METADATA_DISABLED=true
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_PROFILE
```

Run commands in a subshell that loads the file, so your normal shell keeps pointing at real AWS. If the account comes back as `000000000000`, you are talking to the emulator:

```bash
( . ~/.aws/emulator/9297.env && aws sts get-caller-identity )
```

The emulator sends telemetry by default. Add `-e EMULATOR_TELEMETRY=off` to `docker run` to turn it off.

## Step 2: Point Spring Boot at the emulator

The backend reads the same variables as the CLI, through `application.yml`:

```yaml
cloudcart:
  aws:
    endpoint: ${AWS_ENDPOINT_URL:}
    region: ${AWS_REGION:us-east-1}
    ca-bundle: ${AWS_CA_BUNDLE:}
    allow-real-aws: false
    table-name: cloudcart-products
    bucket-name: cloudcart-images
```

I changed three things in the client setup to get from “connection refused” to a working app.

**1. Override the endpoint.** Each client gets `endpointOverride` when an endpoint is set. Credentials come from the default provider chain, which reads the emulator's credentials file through `AWS_SHARED_CREDENTIALS_FILE`.

**2. Use path-style S3.** By default the SDK addresses a bucket as `cloudcart-images.127.0.0.1`, which doesn't resolve. `forcePathStyle(true)` puts the bucket in the path instead.

```java
@Bean(destroyMethod = "close")
public S3Client s3Client(SdkHttpClient http) {
    S3ClientBuilder b = S3Client.builder()
            .httpClient(http)
            .region(Region.of(props.region()))
            .credentialsProvider(DefaultCredentialsProvider.builder().build());
    if (props.hasEndpoint()) {
        b.endpointOverride(URI.create(props.endpoint())).forcePathStyle(true);
    }
    return b.build();
}
```

**3. Trust the emulator’s certificate, and only there.** The emulator serves HTTPS with a certificate it generates on every start. The common Java advice is a JVM-wide trust store, but that replaces the JVM’s default trust store and you have to rebuild it after every emulator restart. Instead, I load `ca.pem` into the SDK's own HTTP client, so only the AWS clients trust it:

```java
@Bean(destroyMethod = "close")
public SdkHttpClient awsHttpClient() throws Exception {
    Apache5HttpClient.Builder builder = Apache5HttpClient.builder();
    if (props.hasCaBundle()) {
        TrustManagerFactory tmf = trustManagersFor(Path.of(props.caBundle()));
        builder.tlsTrustManagersProvider(tmf::getTrustManagers);
    }
    return builder.build();
}
```

The backend reads the certificate once at startup, so restart the backend after you restart the emulator. The SDK’s original `ApacheHttpClient` is now deprecated, and `Apache5HttpClient` from the `apache5-client` module replaces it.

## Step 3: Create the table and bucket on startup

The emulator keeps everything in memory, so after every restart the table and bucket are gone. The backend creates them if they are missing, which makes startup idempotent:

```java
private void ensureTable() {
    String name = props.tableName();
    try {
        dynamo.describeTable(r -> r.tableName(name));
        return;
    } catch (ResourceNotFoundException e) {
        log.info("Creating DynamoDB table {}", name);
    }
    dynamo.createTable(r -> r.tableName(name)
            .billingMode(BillingMode.PAY_PER_REQUEST)
            .attributeDefinitions(AttributeDefinition.builder()
                    .attributeName("id").attributeType(ScalarAttributeType.S).build())
            .keySchema(KeySchemaElement.builder()
                    .attributeName("id").keyType(KeyType.HASH).build()));
    // As on AWS, a new table is CREATING until it becomes ACTIVE.
    dynamo.waiter().waitUntilTableExists(r -> r.tableName(name));
}
```

Keep the waiter. Like real DynamoDB, the emulator reports a new table as `CREATING` before it becomes `ACTIVE`, so code that writes straight after `CreateTable` can fail. The S3 side works the same way: `HeadBucket`, then `CreateBucket` and a waiter if the bucket is missing.

## The bug the emulator caught

My first version ran this setup in an `ApplicationRunner`. On the first start against a fresh emulator, my health-check loop got two 502 errors with `ResourceNotFoundException`.

The cause: Spring Boot starts Tomcat before it calls `ApplicationRunner` beans. For a moment the API accepted requests while the table didn't exist yet. Against an existing table I would never have seen it.

I fixed it by moving setup earlier in the lifecycle:

- `AwsResourceInitializer` implements `InitializingBean`, so the table and bucket exist before the context finishes starting.
- `CatalogSeeder` implements `SmartInitializingSingleton` and depends on the initializer, so seeding runs after setup and still before the web server opens.

After the fix, the startup log shows the table and bucket checks before Tomcat started on port 8080. The emulator starts empty, so each run took the cold-start path, the one with the bug.

## Step 4: Test against the emulator, with guardrails

The integration test runs the real service layer, with no mocks, against its own table and bucket so it never touches the app’s catalog. JUnit skips it unless you set an emulator endpoint:

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE, properties = {
        "cloudcart.aws.table-name=cloudcart-products-it",
        "cloudcart.aws.bucket-name=cloudcart-images-it",
        "cloudcart.seed=false"})
@EnabledIfEnvironmentVariable(named = "AWS_ENDPOINT_URL", matches = ".+")
class EmulatorIntegrationTest {

    @Autowired
    ProductService service;

    @Test
    void productAndImageRoundTrip() {
        Product created = service.create(new ProductRequest("Test Lamp", "A lamp", "Home",
                new BigDecimal("12.34"), 3));
        assertThat(service.get(created.getId()).getName()).isEqualTo("Test Lamp");

        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 1, 2, 3};
        service.attachImage(created.getId(), png, "image/png");
        assertThat(service.image(created.getId()).bytes()).isEqualTo(png);

        service.delete(created.getId());
        assertThatThrownBy(() -> service.get(created.getId()))
                .isInstanceOf(NotFoundException.class);
    }
}
```

The full test also covers scans by category, updates, replacing an image (and deleting the old S3 object) and rejecting an unsupported file type. The whole run takes about 6 seconds.

I needed the guardrails as much as the tests. Point an SDK at a local endpoint, and the worst failure is code that talks to real AWS without you noticing. CloudCart has two layers of protection:

1. **The app refuses to start without an endpoint.** If `AWS_ENDPOINT_URL` is empty, `AwsConfig` throws on startup unless you set `cloudcart.aws.allow-real-aws` to `true` on purpose.
2. **The scripts check the account.** `scripts/run-backend.sh` and `scripts/test-backend.sh` check the emulator's health endpoint, load the env file and stop unless `aws sts get-caller-identity` returns `000000000000`.

The API returns emulator errors as HTTP 502 with the AWS error code, so you can spot coverage gaps. An operation the emulator doesn't support comes back as `NotImplemented`; your configuration is fine, and your emulator build lacks that operation.

## Limits worth knowing

AWS describes the emulator as a development and testing tool and built in these limits on purpose:

- **State is in memory only.** Stopping the container deletes every table, item, bucket and object. To reset it, restart it; the emulator has no reset call.
- **One account and one Region per emulator.** It accepts any Region but doesn’t keep resources apart by Region. To test several Regions, run one emulator per Region on its own port.
- **Not for security testing.** It checks request signatures, but it never denies a request signed with its own keys. Don’t use it to test IAM policies, bucket policies or KMS key policies.
- **Not for production.** It makes no durability or security guarantees, so keep production data out of it.
- **Coverage depends on the build.** The emulator doesn’t implement every operation of every service. Check the operations your app relies on, and keep the emulator on the latest release.

None of these limits got in my way on CloudCart, since I only needed a fast, disposable place to run DynamoDB and S3 code.

## Try it yourself

The full code is on GitHub: [github.com/ik2478/cloudcart](https://github.com/ik2478/cloudcart). You need JDK 21, Node.js 18 or later, Docker, the AWS CLI and the emulator running as in Step 1.

```bash
git clone https://github.com/ik2478/cloudcart.git
cd cloudcart

# Backend on http://localhost:8080: creates the table and bucket, seeds 8 products
./scripts/run-backend.sh

# Integration tests against the emulator
./scripts/test-backend.sh

# Frontend on http://localhost:5173, in another terminal
cd frontend && npm install && npm run dev
```

You can inspect what the app stored with the AWS CLI:

```bash
( . ~/.aws/emulator/9297.env && aws dynamodb scan --table-name cloudcart-products --select COUNT )
( . ~/.aws/emulator/9297.env && aws s3 ls s3://cloudcart-images --recursive )
```

I noticed the shorter feedback loop most. Each run starts from an empty emulator and finishes its tests in about 6 seconds, without costing money or touching a real account. If you build on AWS, run your next feature against AWS Emulator before you deploy it.

