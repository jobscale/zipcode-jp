import * as cdk from 'aws-cdk-lib/core';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as targets from 'aws-cdk-lib/aws-scheduler-targets';

export const schedule = stack => {
  const repository = ecr.Repository.fromRepositoryName(stack, 'NewsTopRepository',
    'news-top',
  );
  const { version } = stack.context;
  const tagOrDigest = `lambda-${version}`;

  const container = new lambda.Function(stack, 'NewsTopFunction', {
    functionName: `${stack.stackName}-news-top`,
    logGroup: new logs.LogGroup(stack, 'NewsTopFunctionLogGroup', {
      logGroupName: `/aws/lambda/${stack.stackName}-news-top`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.SIX_MONTHS,
      logGroupClass: logs.LogGroupClass.INFREQUENT_ACCESS,
    }),
    loggingFormat: lambda.LoggingFormat.JSON,
    systemLogLevelV2: lambda.SystemLogLevel.INFO,
    code: lambda.EcrImageCode.fromEcrImage(repository, {
      tagOrDigest,
    }),
    handler: lambda.Handler.FROM_IMAGE,
    runtime: lambda.Runtime.FROM_IMAGE,
    timeout: cdk.Duration.seconds(300),
    memorySize: 380,
    environment: {
      ENV: stack.context.envName === 'stg' ? 'dev' : stack.context.envName,
      BUCKET: stack.context.news.bucket,
    },
  });

  container.addToRolePolicy(new iam.PolicyStatement({
    actions: [
      'dynamodb:GetItem',
      'dynamodb:BatchGetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:BatchWriteItem',
      'dynamodb:Query',
      'dynamodb:Scan',
    ],
    resources: [stack.formatArn({ service: 'dynamodb', resource: 'table', resourceName: '*' })],
  }));

  container.addToRolePolicy(new iam.PolicyStatement({
    actions: [
      's3:GetObject',
      's3:PutObject',
      's3:DeleteObject',
      's3:ListBucket',
    ],
    resources: [stack.formatArn({ service: 's3', resource: '*', region: '', account: '' })],
  }));

  const { cron } = scheduler.ScheduleExpression;
  new scheduler.Schedule(stack, 'NewsTopSchedule', {
    schedule: cron({ minute: '14/11' }),
    target: new targets.LambdaInvoke(container, { retryAttempts: 0 }),
  });
};
