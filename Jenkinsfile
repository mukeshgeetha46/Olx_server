
pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    environment {
        IMAGE_NAME = 'ghcr.io/mukeshgeetha46/quicksell-server'
        K8S_NAMESPACE = 'default'
        DEPLOYMENT_NAME = 'quicksell-server'
        CONTAINER_NAME = 'quicksell-server'
        K8S_API = 'https://127.0.0.1:6443'
        K8S_CA = '/etc/jenkins/k3s/server-ca.crt'
        HEALTH_URL = 'https://30081-agq3wmlxjknaupwlvz7a3rzqk4.instabox.tech/health'
    }

    stages {

        stage('Checkout') {
            steps {
                deleteDir()
                checkout scm

                script {
                    def commit = sh(
                        script: 'git rev-parse --short=12 HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${commit}-${env.BUILD_NUMBER}"
                    env.FULL_IMAGE = "${env.IMAGE_NAME}:${env.IMAGE_TAG}"
                }

                echo "Building image: ${env.FULL_IMAGE}"
            }
        }

        stage('Code Validation') {
            steps {
                sh '''
                    docker run --rm \
                        -v "$PWD:/app:ro" \
                        -w /app \
                        node:22-bookworm-slim \
                        sh -c 'find src -type f -name "*.js" -exec node --check {} \\;'
                '''
            }
        }

        stage('Build Docker Image') {
            steps {
                sh '''
                    docker build --pull -t "$FULL_IMAGE" .
                '''
            }
        }

        stage('Push to GHCR') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'ghcr-credentials',
                        usernameVariable: 'GHCR_USER',
                        passwordVariable: 'GHCR_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export DOCKER_CONFIG=$(mktemp -d)
                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT

                        printf '%s' "$GHCR_TOKEN" | \
                            docker login ghcr.io \
                            -u "$GHCR_USER" \
                            --password-stdin

                        docker push "$FULL_IMAGE"
                    '''
                }
            }
        }

        stage('Test Kubernetes Access') {
            steps {
                withCredentials([
                    string(
                        credentialsId: 'k8s-backend-deploy-token',
                        variable: 'K8S_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        curl --fail --silent --show-error \
                            --cacert "$K8S_CA" \
                            --header "Authorization: Bearer $K8S_TOKEN" \
                            "$K8S_API/apis/apps/v1/namespaces/$K8S_NAMESPACE/deployments/$DEPLOYMENT_NAME" \
                            -o /dev/null

                        echo "Kubernetes authentication successful"
                    '''
                }
            }
        }

        stage('Database Migration') {
            steps {
                withCredentials([
                    string(
                        credentialsId: 'k8s-backend-deploy-token',
                        variable: 'K8S_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export KUBECONFIG=$(mktemp)
                        chmod 600 "$KUBECONFIG"
                        trap 'rm -f "$KUBECONFIG"' EXIT

                        cat > "$KUBECONFIG" <<EOF
apiVersion: v1
kind: Config
clusters:
- cluster:
    certificate-authority: ${K8S_CA}
    server: ${K8S_API}
  name: k3s
contexts:
- context:
    cluster: k3s
    namespace: ${K8S_NAMESPACE}
    user: jenkins-backend-deployer
  name: jenkins
current-context: jenkins
users:
- name: jenkins-backend-deployer
  user:
    token: ${K8S_TOKEN}
EOF

                        JOB_NAME=$(kubectl set image \
                            -f k8s/migration-job.yaml \
                            migration="$FULL_IMAGE" \
                            --local -o yaml | \
                            kubectl create -f - \
                            -o jsonpath='{.metadata.name}')

                        test -n "$JOB_NAME"

                        echo "Migration Job: $JOB_NAME"

                        if ! kubectl wait \
                            --for=condition=complete \
                            job/"$JOB_NAME" \
                            --timeout=330s; then

                            kubectl describe job "$JOB_NAME" || true
                            kubectl logs job/"$JOB_NAME" || true

                            echo "Database migration failed"
                            exit 1
                        fi

                        kubectl logs job/"$JOB_NAME"

                        echo "Database migration successful"
                    '''
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                withCredentials([
                    string(
                        credentialsId: 'k8s-backend-deploy-token',
                        variable: 'K8S_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export KUBECONFIG=$(mktemp)
                        chmod 600 "$KUBECONFIG"
                        trap 'rm -f "$KUBECONFIG"' EXIT

                        cat > "$KUBECONFIG" <<EOF
apiVersion: v1
kind: Config
clusters:
- cluster:
    certificate-authority: ${K8S_CA}
    server: ${K8S_API}
  name: k3s
contexts:
- context:
    cluster: k3s
    namespace: ${K8S_NAMESPACE}
    user: jenkins-backend-deployer
  name: jenkins
current-context: jenkins
users:
- name: jenkins-backend-deployer
  user:
    token: ${K8S_TOKEN}
EOF

                        echo "Deploying $FULL_IMAGE"

                        kubectl set image \
                            deployment/"$DEPLOYMENT_NAME" \
                            "$CONTAINER_NAME=$FULL_IMAGE"

                        kubectl rollout status \
                            deployment/"$DEPLOYMENT_NAME" \
                            --timeout=180s
                    '''
                }
            }
        }

        stage('Health Check') {
            steps {
                sh '''
                    curl --fail --silent --show-error \
                        --retry 5 \
                        --retry-delay 5 \
                        --connect-timeout 10 \
                        --max-time 20 \
                        "$HEALTH_URL"

                    echo
                    echo "Backend health check successful"
                '''
            }
        }
    }

    post {
        success {
            echo "Backend CI/CD pipeline completed successfully"
            echo "Deployed image: ${env.FULL_IMAGE}"
        }

        failure {
            echo "Pipeline failed. Check the failed stage logs."
        }

        always {
            sh '''
                if [ -n "${FULL_IMAGE:-}" ]; then
                    docker image rm "$FULL_IMAGE" || true
                fi
            '''
        }
    }
}
